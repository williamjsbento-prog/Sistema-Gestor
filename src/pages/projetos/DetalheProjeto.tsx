import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Pencil, Target } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Abas, BarraProgresso, Botao, CabecalhoPagina, Cartao, Modal, Selo, useAviso } from '@/components/ui';
import { Cronograma } from './cronograma/Cronograma';
import { TabelaAcoes } from '@/components/acoes/TabelaAcoes';
import { EXPLICACAO_QUADRANTE, type Quadrante } from '@/domain/calc';
import { podeEditarIniciativa } from '@/domain/permissions';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { CONFIG_MODULO, ContextoModulo, textoErro, useProjetos, type TipoModulo } from './dados';
import { GraficoKpiPlano } from './GraficoKpiPlano';
import { QuadroTarefas } from '@/components/acoes/QuadroTarefas';
import { FormProjeto } from './FormProjeto';
import { TermoAbertura } from './TermoAbertura';
import { hojeISO } from '@/domain/calc';
import { resumoTermo } from '@/domain/termo';

const NOME_TABELA: Record<string, string> = { projeto_entregas: 'entrega', projeto_itens: 'premissa/restrição', projeto_riscos: 'risco', projeto_custos: 'custo' };

export function DetalheProjeto({ tipo = 'projeto' }: { tipo?: TipoModulo }) {
  return <ContextoModulo.Provider value={tipo}><Detalhe tipo={tipo} /></ContextoModulo.Provider>;
}

function Detalhe({ tipo }: { tipo: TipoModulo }) {
  const cfg = CONFIG_MODULO[tipo];
  const { id = '' } = useParams();
  const { eu } = useEu();
  const n = useNomes();
  const navegar = useNavigate();
  const { erro, salvo } = useAviso();
  const { linhas, carregando } = useProjetos({ incluirArquivados: true });
  const { dados: perspectivas } = useTabela('perspectivas');
  const { dados: auditoria } = useTabela('auditoria');
  const { dados: kpis } = useTabela('kpis');
  const { dados: lancs } = useTabela('kpi_lancamentos');
  const [aba, setAba] = useState<'resumo' | 'termo' | 'acoes' | 'cronograma' | 'kpis' | 'historico'>('resumo');
  const filtroTermo = { iniciativa_id: id };
  const { dados: entregas } = useTabela('projeto_entregas', filtroTermo);
  const { dados: riscos } = useTabela('projeto_riscos', filtroTermo);
  const { dados: itensTermo } = useTabela('projeto_itens', filtroTermo);
  const { dados: custos } = useTabela('projeto_custos', filtroTermo);
  const [modoTarefas, setModoTarefas] = useState<'lista' | 'quadro'>(tipo === 'plano' ? 'quadro' : 'lista');
  const [editando, setEditando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const l = linhas.find((x) => x.p.id === id);

  const historico = useMemo(() => {
    if (!l) return [];
    const ids = new Set([l.p.id, ...l.acoes.map((a) => a.id), ...entregas.map((x) => x.id), ...riscos.map((x) => x.id), ...itensTermo.map((x) => x.id), ...custos.map((x) => x.id)]);
    return auditoria.filter((a) => a.registro_id && ids.has(a.registro_id)).sort((a, b) => b.em.localeCompare(a.em)).slice(0, 200);
  }, [auditoria, l, entregas, riscos, itensTermo, custos]);

  if (!l) return carregando ? null : <p className="text-texto-sec">Não encontrado. <Link className="text-primary" to={`${cfg.rota}?vista=lista`}>Voltar</Link></p>;
  const { p, r, m, objetivos } = l;
  const pode = podeEditarIniciativa(eu, p);
  const ehProjeto = tipo === 'projeto';
  const termo = resumoTermo({ entregas, riscos, itens: itensTermo, custos, investimento: p.investimento_previsto, hoje: hojeISO() });

  const acao = (patch: Parameters<typeof store.atualizar<'iniciativas'>>[2]) =>
    store.atualizar('iniciativas', { id: p.id }, patch).then(salvo).catch((e) => erro(textoErro(e)));

  async function excluir() {
    try {
      // Filhos primeiro (no modo demonstração não há ON DELETE CASCADE).
      for (const t of ['projeto_entregas', 'projeto_itens', 'projeto_riscos', 'projeto_custos'] as const) await store.remover(t, { iniciativa_id: p.id });
      await store.remover('acoes', { iniciativa_id: p.id });
      await store.remover('matriz', { iniciativa_id: p.id });
      await store.remover('iniciativa_objetivos', { iniciativa_id: p.id });
      await store.remover('iniciativa_kpis', { iniciativa_id: p.id });
      await store.remover('iniciativas', { id: p.id });
      navegar(`${cfg.rota}?vista=lista`);
    } catch (e) { erro(textoErro(e)); }
  }

  const menu = pode ? [
    { rotulo: p.arquivado ? 'Desarquivar' : 'Arquivar', onClick: () => acao({ arquivado: !p.arquivado }) },
    p.status_manual === 'cancelado'
      ? { rotulo: `Reativar ${cfg.singular}`, onClick: () => acao({ status_manual: null }) }
      : { rotulo: `Cancelar ${cfg.singular}`, onClick: () => acao({ status_manual: 'cancelado' }) },
    { rotulo: `Excluir ${cfg.singular}`, onClick: () => setExcluindo(true) },
  ] : undefined;

  const Info = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => (
    <div><dt className="text-xs text-texto-sec">{rotulo}</dt><dd className="mt-0.5 text-sm">{children || '—'}</dd></div>
  );

  return (
    <>
      <Link to={`${cfg.rota}?vista=lista`} className="mb-2 inline-flex items-center gap-1 text-sm text-texto-sec hover:text-primary"><ArrowLeft size={14} /> {cfg.titulo}</Link>
      <CabecalhoPagina
        titulo={<span><span className="text-texto-sec">{p.codigo}</span> {p.nome}{p.arquivado && <span className="ml-2 align-middle text-xs font-normal text-texto-sec">(arquivado)</span>}</span>}
        subtitulo={`${n.setor(p.setor_id)?.nome ?? 'Sem setor'} · ${n.pessoa(p.responsavel_id)}`}
        menu={menu} acao={pode && <Botao variante="secundario" onClick={() => setEditando(true)}><Pencil size={15} /> Editar</Botao>} />

      <Cartao className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="col-span-2"><p className="mb-1 text-xs text-texto-sec">Progresso {r.pctTempo !== null && `· ${r.pctTempo}% do tempo`}</p><BarraProgresso pct={r.pct} /></div>
        <Info rotulo="Etapa"><Selo texto={r.etapa} /></Info>
        <Info rotulo="Prazo"><Selo texto={r.prazo} /></Info>
        <Info rotulo="Período">{fmtData(r.inicio)} a {fmtData(r.fim)}</Info>
        <Info rotulo={cfg.tarefas}>{r.concluidas}/{r.nAcoes} concluídas{r.atrasadas > 0 && <span className="text-farol-vermelho"> · {r.atrasadas} atrasada(s)</span>}</Info>
      </Cartao>

      <Abas ativa={aba} onChange={setAba} abas={[
        { id: 'resumo', rotulo: 'Resumo' },
        ...(ehProjeto ? [{ id: 'termo' as const, rotulo: 'Termo de abertura' }] : []),
        { id: 'acoes', rotulo: `${cfg.tarefas} (${l.acoes.length})` },
        { id: 'cronograma', rotulo: 'Cronograma' },
        { id: 'kpis', rotulo: `Indicadores vinculados (${l.kpis.length})` },
        ...(eu.perfil === 'admin' ? [{ id: 'historico' as const, rotulo: 'Histórico' }] : []),
      ]} />

      {aba === 'resumo' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Cartao className="space-y-4 lg:col-span-2">
            <Info rotulo={cfg.rotuloObjetivo}>{p.objetivo_problema && <p className="whitespace-pre-wrap">{p.objetivo_problema}</p>}</Info>
            <Info rotulo={cfg.rotuloResultado}>{p.resultado_esperado && <p className="whitespace-pre-wrap">{p.resultado_esperado}</p>}</Info>
            <Info rotulo="Observações">{p.observacoes && <p className="whitespace-pre-wrap">{p.observacoes}</p>}</Info>
            <dl className="grid grid-cols-2 gap-4 border-t border-borda pt-4 sm:grid-cols-4">
              <Info rotulo="Início planejado">{fmtData(p.inicio)}</Info>
              <Info rotulo="Término planejado">{fmtData(p.fim)}</Info>
              <Info rotulo="Prioridade"><Selo texto={p.prioridade} /></Info>
              <Info rotulo="Report para Gestão">{p.report_gestao ? 'Sim' : 'Não'}</Info>
            </dl>
          </Cartao>
          <div className="space-y-4">
            {ehProjeto && (termo.totalEntregas > 0 || termo.riscosAltos.length > 0 || termo.premissasQuebradas.length > 0 || termo.estourou) && (
              <Cartao>
                <button className="mb-2 text-sm font-semibold hover:text-primary" onClick={() => setAba('termo')}>Termo de abertura</button>
                <ul className="space-y-1.5 text-sm">
                  {termo.totalEntregas > 0 && <li>Entregas: {termo.entregues} de {termo.totalEntregas}{termo.entregasAtrasadas > 0 && <span className="text-farol-vermelho"> · {termo.entregasAtrasadas} atrasada(s)</span>}</li>}
                  {termo.riscosAltos.map((x) => <li key={x.id} className="flex items-start gap-1.5 text-farol-vermelho"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> Risco alto: {x.descricao}</li>)}
                  {termo.premissasQuebradas.map((x) => <li key={x.id} className="text-farol-vermelho">Premissa não cumprida: {x.texto}</li>)}
                  {termo.estourou && <li className="text-farol-vermelho">Custos acima do previsto ({termo.pctCusto}%)</li>}
                </ul>
              </Cartao>
            )}
            {cfg.temMatriz && <Cartao>
              <p className="mb-2 text-sm font-semibold">Matriz Impacto × Esforço</p>
              {m?.quadrante ? <>
                <Selo texto={m.quadrante} />
                <p className="mt-2 text-sm text-texto-sec">Impacto {m.impacto?.toLowerCase()} · esforço {m.esforco?.toLowerCase()}. {EXPLICACAO_QUADRANTE[m.quadrante as Quadrante]}</p>
              </> : <p className="text-sm text-texto-sec">Não preenchida.</p>}
            </Cartao>}
            <Cartao>
              <p className="mb-2 text-sm font-semibold">Indicadores vinculados</p>
              {!l.kpis.length && <p className="text-sm text-texto-sec">Nenhum KPI ligado.</p>}
              <ul className="space-y-1">{l.kpis.map((kid) => { const k = kpis.find((x) => x.id === kid); return k && (
                <li key={kid}><button className="text-left text-sm hover:text-primary" onClick={() => setAba('kpis')}>{k.nome}</button></li>); })}</ul>
            </Cartao>
            <Cartao>
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Target size={15} className="text-primary" /> Objetivos estratégicos</p>
              {!objetivos.length && <p className="text-sm text-texto-sec">Ainda não ligado ao mapa.{pode && ' Use “Editar” para escolher os objetivos.'}</p>}
              <ul className="space-y-1.5">
                {objetivos.map((oid) => {
                  const o = n.objetivos.find((x) => x.id === oid);
                  const per = perspectivas.find((x) => x.id === o?.perspectiva_id);
                  return (
                    <li key={oid}>
                      <Link to={`/estrategia?objetivo=${oid}`} className="flex items-start gap-2 text-sm hover:text-primary">
                        <i className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: per?.cor ?? '#ADB5BD' }} />
                        <span>{o?.titulo ?? '—'}<span className="block text-xs text-texto-sec">{per?.nome}</span></span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Cartao>
          </div>
        </div>
      )}
      {aba === 'acoes' && (
        <>
          <div className="mb-3 flex rounded-lg border border-borda bg-white p-0.5 text-sm w-fit">
            {(['quadro', 'lista'] as const).map((m) => (
              <button key={m} onClick={() => setModoTarefas(m)} className={`rounded-md px-3 py-1 ${modoTarefas === m ? 'bg-primary text-white' : 'text-texto-sec'}`}>{m === 'quadro' ? 'Quadro' : 'Lista'}</button>
            ))}
          </div>
          {modoTarefas === 'quadro' ? <QuadroTarefas iniciativa={p} /> : <TabelaAcoes iniciativa={p} chaveFiltro={`${tipo}:${p.id}`} />}
        </>
      )}
      {aba === 'termo' && ehProjeto && <TermoAbertura projeto={p} pode={pode} kpis={l.kpis.map((kid) => kpis.find((k) => k.id === kid)).filter((k): k is NonNullable<typeof k> => !!k)} />}
      {aba === 'cronograma' && <Cronograma iniciativa={p} />}
      {aba === 'kpis' && (
        <div className="space-y-4">
          {!l.kpis.length && <Cartao><p className="text-sm text-texto-sec">Ligue KPIs pelo botão “Editar” para acompanhar se {cfg.artigo} {cfg.singular} está movendo os indicadores.</p></Cartao>}
          {l.kpis.map((kid) => { const k = kpis.find((x) => x.id === kid); return k && (
            <Cartao key={kid}><GraficoKpiPlano kpi={k} lancs={lancs.filter((x) => x.kpi_id === kid)} inicio={r.inicio} fim={r.fim} acoes={l.acoes} /></Cartao>); })}
        </div>
      )}
      {aba === 'historico' && (
        <Cartao className="p-0">
          {!historico.length && <p className="p-6 text-sm text-texto-sec">Sem registros. (No modo demonstração o histórico não é gravado.)</p>}
          <ul className="divide-y divide-borda text-sm">
            {historico.map((h) => (
              <li key={h.id} className="flex flex-wrap gap-x-3 px-4 py-2.5">
                <span className="w-36 text-texto-sec">{new Date(h.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                <span className="w-40">{n.pessoa(h.usuario_id)}</span>
                <span className="text-texto-sec">{{ INSERT: 'criou', UPDATE: 'alterou', DELETE: 'excluiu' }[h.operacao]} {NOME_TABELA[h.tabela] ?? (h.tabela === 'acoes' ? cfg.tarefa : h.tabela === 'iniciativas' ? cfg.singular : h.tabela)}</span>
                {h.tabela === 'projeto_itens' && h.operacao === 'UPDATE' && (h.depois as { quebrada?: boolean } | null)?.quebrada === true && <span className="text-farol-vermelho">— marcou premissa como não cumprida</span>}
                {h.operacao === 'UPDATE' && h.depois && <span className="text-xs text-texto-sec">({Object.keys(h.depois).join(', ')})</span>}
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <FormProjeto aberto={editando} projeto={p} onFechar={() => setEditando(false)} />
      <Modal titulo={`Excluir ${cfg.singular}`} aberto={excluindo} onFechar={() => setExcluindo(false)}>
        <p className="text-sm">Excluir <b>{p.codigo} · {p.nome}</b> e {l.acoes.length} {cfg.tarefa}(s)? Não dá para desfazer. Se quiser só tirar da lista, use “Arquivar”.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao variante="secundario" onClick={() => setExcluindo(false)}>Voltar</Botao>
          <Botao variante="perigo" onClick={excluir}>Excluir</Botao>
        </div>
      </Modal>
    </>
  );
}
