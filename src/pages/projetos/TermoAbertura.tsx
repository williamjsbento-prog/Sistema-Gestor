import { useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { BarraProgresso, Botao, Cadeado, CampoLinha, Cartao, Entrada, TextoSalvo, cx, useAviso } from '@/components/ui';
import { hojeISO } from '@/domain/calc';
import { lerNumero } from '@/domain/kpiFicha';
import { temRecurso } from '@/domain/planos';
import { COR_NIVEL, LETRAS_SMART, entregaAtrasada, nivelRisco, resumoTermo, smartPreenchido } from '@/domain/termo';
import { fmtData, fmtMoeda } from '@/lib/format';
import { urlSegura } from '@/lib/seguranca';
import type { ImpactoRisco, Iniciativa, Kpi, NivelRisco3, ProjetoItem, Smart } from '@/types/db';
import { textoErro } from './dados';

const OPC_STATUS = [{ valor: 'prevista', rotulo: 'Prevista' }, { valor: 'entregue', rotulo: 'Entregue' }, { valor: 'aprovada', rotulo: 'Aprovada pelo cliente' }];
const OPC_PROB = [{ valor: 'baixa', rotulo: 'Baixa' }, { valor: 'media', rotulo: 'Média' }, { valor: 'alta', rotulo: 'Alta' }];
const OPC_IMP = [{ valor: 'baixo', rotulo: 'Baixo' }, { valor: 'medio', rotulo: 'Médio' }, { valor: 'alto', rotulo: 'Alto' }];
const OPC_RESP = [{ valor: 'mitigar', rotulo: 'Mitigar' }, { valor: 'evitar', rotulo: 'Evitar' }, { valor: 'transferir', rotulo: 'Transferir' }, { valor: 'aceitar', rotulo: 'Aceitar' }];
const OPC_SIT = [{ valor: 'aberto', rotulo: 'Aberto' }, { valor: 'fechado', rotulo: 'Fechado' }];
const CATEGORIAS = ['Pessoal', 'Consultoria', 'Software', 'Equipamentos', 'Materiais', 'Deslocamento', 'Treinamento', 'Outros'];

function Secao({ n, titulo, dica, extra, children }: { n: number; titulo: string; dica: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Cartao>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-lavanda text-xs text-primary">{n}</span>{titulo}</p>
          <p className="ml-8 text-xs text-texto-sec">{dica}</p>
        </div>
        {extra}
      </div>
      {children}
    </Cartao>
  );
}

const BotaoExcluir = ({ rotulo, onClick }: { rotulo: string; onClick: () => void }) => (
  <button aria-label={rotulo} title={rotulo} onClick={onClick} className="rounded p-1 text-texto-sec hover:text-farol-vermelho"><Trash2 size={15} /></button>
);

/** Termo de abertura: SMART, escopo, entregas, premissas/restrições, riscos, investimento e custos. */
export function TermoAbertura({ projeto: p, pode, kpis }: { projeto: Iniciativa; pode: boolean; kpis: Kpi[] }) {
  const { plano } = useEu();
  const n = useNomes();
  const { erro } = useAviso();
  const filtro = { iniciativa_id: p.id };
  const entregas = [...useTabela('projeto_entregas', filtro).dados].sort((a, b) => a.ordem - b.ordem || (a.data_prevista ?? '9').localeCompare(b.data_prevista ?? '9'));
  const itens = [...useTabela('projeto_itens', filtro).dados].sort((a, b) => a.ordem - b.ordem);
  const riscos = useTabela('projeto_riscos', filtro).dados;
  const custos = [...useTabela('projeto_custos', filtro).dados].sort((a, b) => b.data.localeCompare(a.data));
  const hoje = hojeISO();
  const r = resumoTermo({ entregas, riscos, itens, custos, investimento: p.investimento_previsto, hoje });
  const pro = temRecurso(plano, 'smartGuiado');

  const pessoas = [{ valor: '', rotulo: '—' }, ...n.usuarios.map((u) => ({ valor: u.id, rotulo: u.nome }))];
  const atualizarIni = (patch: Partial<Iniciativa>) => store.atualizar('iniciativas', { id: p.id }, patch).then(() => undefined).catch((e) => { throw new Error(textoErro(e)); });
  const salvarSmart = (chave: keyof Smart) => (v: string) => atualizarIni({ smart: { ...(p.smart ?? {}), [chave]: v.trim() || (chave === 'kpi_id' ? null : '') } });
  const tentar = (f: () => Promise<unknown>) => f().catch((e) => erro(textoErro(e)));
  const ordemNova = (xs: { ordem: number }[]) => (xs.length ? Math.max(...xs.map((x) => x.ordem)) + 1 : 0);

  // formulários de inclusão
  const [novaEnt, setNovaEnt] = useState({ nome: '', data: '' });
  const [novoItem, setNovoItem] = useState<Record<ProjetoItem['tipo'], string>>({ premissa: '', restricao: '' });
  const [novoRisco, setNovoRisco] = useState('');
  const [novoCusto, setNovoCusto] = useState({ data: hoje, categoria: 'Outros', descricao: '', valor: '' });

  const addEntrega = () => tentar(async () => {
    if (!novaEnt.nome.trim()) return;
    await store.inserir('projeto_entregas', { iniciativa_id: p.id, nome: novaEnt.nome.trim(), data_prevista: novaEnt.data || null, ordem: ordemNova(entregas) });
    setNovaEnt({ nome: '', data: '' });
  });
  const addItem = (tipo: ProjetoItem['tipo']) => tentar(async () => {
    const texto = novoItem[tipo].trim(); if (!texto) return;
    await store.inserir('projeto_itens', { iniciativa_id: p.id, tipo, texto, ordem: ordemNova(itens) });
    setNovoItem({ ...novoItem, [tipo]: '' });
  });
  const addRisco = () => tentar(async () => {
    if (!novoRisco.trim()) return;
    await store.inserir('projeto_riscos', { iniciativa_id: p.id, descricao: novoRisco.trim() });
    setNovoRisco('');
  });
  const addCusto = () => tentar(async () => {
    const valor = lerNumero(novoCusto.valor);
    if (!novoCusto.descricao.trim() || valor == null) return erro('Preencha a descrição e o valor.');
    if (valor < 0) return erro('O valor não pode ser negativo.');
    await store.inserir('projeto_custos', { iniciativa_id: p.id, data: novoCusto.data || hoje, categoria: novoCusto.categoria.trim() || 'Outros', descricao: novoCusto.descricao.trim(), valor });
    setNovoCusto({ ...novoCusto, descricao: '', valor: '' });
  });

  const nSmart = smartPreenchido(p.smart);
  const contagem = (prob: NivelRisco3, imp: ImpactoRisco) => riscos.filter((x) => x.status === 'aberto' && x.probabilidade === prob && x.impacto === imp).length;

  return (
    <div className="space-y-4">
      {!pode && <p className="text-xs text-texto-sec">Só quem cuida do setor do projeto edita o termo de abertura.</p>}

      <Secao n={1} titulo="Objetivo SMART" dica="Um objetivo claro, que dá para medir e tem prazo."
        extra={pro && <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-medium', nSmart === 5 ? 'bg-farol-verde/15 text-farol-verde' : 'bg-lavanda text-primary')}>{nSmart === 5 ? 'SMART completo' : `SMART ${nSmart}/5`}</span>}>
        <Cadeado travado={!pro}>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {LETRAS_SMART.map((l) => (
              <div key={l.chave}>
                <p className="mb-1 text-sm font-medium"><span className="mr-1 font-bold text-primary">{l.letra}</span>{l.titulo}</p>
                <TextoSalvo valor={p.smart?.[l.chave] ?? ''} placeholder={l.dica} rows={3} maxLength={600} desabilitado={!pode} salvar={salvarSmart(l.chave)} />
                {l.chave === 'mensuravel' && kpis.length > 0 && (
                  <div className="mt-1 text-xs text-texto-sec">KPI que mede:
                    <CampoLinha tipo="select" valor={p.smart?.kpi_id ?? ''} desabilitado={!pode} salvar={salvarSmart('kpi_id')}
                      opcoes={[{ valor: '', rotulo: 'Nenhum' }, ...kpis.map((k) => ({ valor: k.id, rotulo: k.nome }))]} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </Cadeado>
      </Secao>

      <Secao n={2} titulo="Escopo" dica="Deixe claro o que entra e o que não entra. Evita cobrança do que não foi combinado.">
        <div className="grid gap-4 md:grid-cols-2">
          <div><p className="mb-1 text-sm font-medium">O que o projeto vai fazer</p>
            <TextoSalvo valor={p.escopo ?? ''} rows={5} maxLength={5000} desabilitado={!pode} placeholder="Ex.: Implantar fluxo de caixa, DRE gerencial e rotina semanal de conciliação." salvar={(v) => atualizarIni({ escopo: v.trim() || null })} /></div>
          <div><p className="mb-1 text-sm font-medium">Fora do escopo</p>
            <TextoSalvo valor={p.fora_escopo ?? ''} rows={5} maxLength={5000} desabilitado={!pode} placeholder="Ex.: Contabilidade fiscal, folha de pagamento, troca de sistema." salvar={(v) => atualizarIni({ fora_escopo: v.trim() || null })} /></div>
        </div>
      </Secao>

      <Secao n={3} titulo="Entregas previstas" dica="O que vai ser entregue, quando e por quem."
        extra={r.totalEntregas > 0 && <span className="text-sm text-texto-sec">{r.entregues} de {r.totalEntregas} entregues{r.entregasAtrasadas > 0 && <span className="text-farol-vermelho"> · {r.entregasAtrasadas} atrasada(s)</span>}</span>}>
        {entregas.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs text-texto-sec"><tr><th className="p-1.5">Entrega</th><th className="p-1.5">Prevista</th><th className="p-1.5">Responsável</th><th className="p-1.5">Status</th><th className="p-1.5">Evidência (link)</th><th /></tr></thead>
              <tbody>
                {entregas.map((e) => {
                  const atrasada = entregaAtrasada(e, hoje); const link = urlSegura(e.evidencia);
                  return (
                    <tr key={e.id} className={cx('border-t border-borda', atrasada && 'bg-farol-vermelho/5')}>
                      <td className="p-1"><CampoLinha valor={e.nome} desabilitado={!pode} salvar={async (v) => { if (!v.trim()) throw new Error('A entrega precisa de um nome.'); await store.atualizar('projeto_entregas', { id: e.id }, { nome: v.trim() }); }} /></td>
                      <td className="w-36 p-1">{pode ? <CampoLinha tipo="date" valor={e.data_prevista ?? ''} salvar={(v) => store.atualizar('projeto_entregas', { id: e.id }, { data_prevista: v || null })} />
                        : <span className="px-1.5">{fmtData(e.data_prevista)}</span>}
                        {atrasada && <span className="block px-1.5 text-xs text-farol-vermelho">Atrasada</span>}</td>
                      <td className="w-44 p-1"><CampoLinha tipo="select" valor={e.responsavel_id ?? ''} opcoes={pessoas} desabilitado={!pode} salvar={(v) => store.atualizar('projeto_entregas', { id: e.id }, { responsavel_id: v || null })} /></td>
                      <td className="w-48 p-1"><CampoLinha tipo="select" valor={e.status} opcoes={OPC_STATUS} desabilitado={!pode}
                        salvar={(v) => store.atualizar('projeto_entregas', { id: e.id }, { status: v as typeof e.status, data_entrega: v === 'prevista' ? null : e.data_entrega ?? hoje })} />
                        {e.data_entrega && <span className="block px-1.5 text-xs text-texto-sec">em {fmtData(e.data_entrega)}</span>}</td>
                      <td className="p-1"><div className="flex items-center gap-1">
                        <CampoLinha valor={e.evidencia ?? ''} desabilitado={!pode} placeholder="https://…"
                          salvar={async (v) => { if (v.trim() && !urlSegura(v.trim())) throw new Error('Use um link que comece com https://'); await store.atualizar('projeto_entregas', { id: e.id }, { evidencia: v.trim() || null }); }} />
                        {link && <a href={link} target="_blank" rel="noopener noreferrer" className="text-primary" aria-label="Abrir evidência"><ExternalLink size={14} /></a>}
                      </div></td>
                      <td className="w-8 p-1">{pode && <BotaoExcluir rotulo={`Excluir entrega ${e.nome}`} onClick={() => confirm(`Excluir a entrega "${e.nome}"?`) && tentar(() => store.remover('projeto_entregas', { id: e.id }))} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!entregas.length && !pode && <p className="text-sm text-texto-sec">Nenhuma entrega cadastrada.</p>}
        {pode && (
          <form className="mt-2 flex flex-wrap gap-2" onSubmit={(ev) => { ev.preventDefault(); addEntrega(); }}>
            <Entrada className="min-w-[14rem] flex-1" maxLength={300} value={novaEnt.nome} onChange={(ev) => setNovaEnt({ ...novaEnt, nome: ev.target.value })} placeholder="Nova entrega (ex.: Relatório de diagnóstico)" />
            <Entrada className="!w-40" type="date" aria-label="Data prevista" value={novaEnt.data} onChange={(ev) => setNovaEnt({ ...novaEnt, data: ev.target.value })} />
            <Botao type="submit" variante="secundario" disabled={!novaEnt.nome.trim()}><Plus size={15} /> Adicionar entrega</Botao>
          </form>
        )}
      </Secao>

      <Secao n={4} titulo="Premissas e restrições" dica="Premissa: o que assumimos como verdade. Restrição: um limite que precisamos respeitar.">
        <div className="grid gap-4 md:grid-cols-2">
          {(['premissa', 'restricao'] as const).map((tipo) => {
            const lista = itens.filter((i) => i.tipo === tipo);
            return (
              <div key={tipo}>
                <p className="mb-1 text-sm font-medium">{tipo === 'premissa' ? 'Premissas' : 'Restrições'}</p>
                <ul className="space-y-1">
                  {lista.map((i) => (
                    <li key={i.id} className={cx('flex items-center gap-2 rounded-lg border border-borda px-2 py-1', i.quebrada && 'border-farol-vermelho/40 bg-farol-vermelho/5')}>
                      <div className="min-w-0 flex-1"><CampoLinha valor={i.texto} desabilitado={!pode} className={i.quebrada ? 'line-through' : ''}
                        salvar={async (v) => { if (!v.trim()) throw new Error('Escreva o texto.'); await store.atualizar('projeto_itens', { id: i.id }, { texto: v.trim() }); }} /></div>
                      {tipo === 'premissa' && (pode
                        ? <label className="flex shrink-0 items-center gap-1 text-xs text-texto-sec"><input type="checkbox" checked={i.quebrada} onChange={(ev) => tentar(() => store.atualizar('projeto_itens', { id: i.id }, { quebrada: ev.target.checked }))} /> Não cumprida</label>
                        : i.quebrada && <span className="shrink-0 text-xs text-farol-vermelho">Não cumprida</span>)}
                      {pode && <BotaoExcluir rotulo={`Excluir ${i.texto}`} onClick={() => tentar(() => store.remover('projeto_itens', { id: i.id }))} />}
                    </li>
                  ))}
                  {!lista.length && !pode && <li className="text-sm text-texto-sec">Nenhuma.</li>}
                </ul>
                {pode && (
                  <form className="mt-2 flex gap-2" onSubmit={(ev) => { ev.preventDefault(); addItem(tipo); }}>
                    <Entrada maxLength={500} value={novoItem[tipo]} onChange={(ev) => setNovoItem({ ...novoItem, [tipo]: ev.target.value })}
                      placeholder={tipo === 'premissa' ? 'Ex.: O cliente envia os extratos até o dia 5' : 'Ex.: Orçamento de até R$ 8.000'} />
                    <Botao type="submit" variante="secundario" disabled={!novoItem[tipo].trim()} aria-label={tipo === 'premissa' ? 'Adicionar premissa' : 'Adicionar restrição'}><Plus size={15} /></Botao>
                  </form>
                )}
              </div>
            );
          })}
        </div>
        {r.premissasQuebradas.length > 0 && <p className="mt-3 text-xs text-farol-vermelho">Premissa não cumprida fica registrada no histórico do projeto: mostra que o atraso não veio de quem executa.</p>}
      </Secao>

      <Secao n={5} titulo="Riscos" dica="O que pode dar errado, a chance de acontecer e o estrago que faria."
        extra={r.riscosAbertos > 0 && <span className="text-sm text-texto-sec">{r.riscosAbertos} aberto(s){r.riscosAltos.length > 0 && <span className="text-farol-vermelho"> · {r.riscosAltos.length} alto(s)</span>}</span>}>
        <div className="space-y-4">
          <div aria-label="Quadro de riscos" className="w-fit">
            <p className="mb-1 text-xs text-texto-sec">Probabilidade ↑ · Impacto →</p>
            <div className="grid grid-cols-[auto_repeat(3,3rem)] gap-1 text-center text-xs">
              {(['alta', 'media', 'baixa'] as const).map((prob) => (
                <div key={prob} className="contents">
                  <span className="flex items-center pr-1 text-texto-sec">{OPC_PROB.find((o) => o.valor === prob)?.rotulo}</span>
                  {(['baixo', 'medio', 'alto'] as const).map((imp) => {
                    const c = contagem(prob, imp);
                    return <span key={imp} className="flex h-10 items-center justify-center rounded-md font-semibold text-white"
                      style={{ background: COR_NIVEL[nivelRisco(prob, imp)], opacity: c ? 1 : 0.25 }}>{c || ''}</span>;
                  })}
                </div>
              ))}
              <span />{OPC_IMP.map((o) => <span key={o.valor} className="text-texto-sec">{o.rotulo}</span>)}
            </div>
          </div>
          <div className="overflow-x-auto">
            {riscos.length > 0 && (
              <table className="w-full min-w-[960px] text-sm">
                <thead className="text-left text-xs text-texto-sec"><tr><th className="min-w-[16rem] p-1.5">Risco</th><th className="p-1.5">Prob.</th><th className="p-1.5">Impacto</th><th className="p-1.5">Nível</th><th className="p-1.5">Resposta</th><th className="p-1.5">O que fazer</th><th className="p-1.5">Responsável</th><th className="p-1.5">Situação</th><th /></tr></thead>
                <tbody>
                  {riscos.map((x) => {
                    const nivel = nivelRisco(x.probabilidade, x.impacto);
                    const up = (patch: Parameters<typeof store.atualizar<'projeto_riscos'>>[2]) => store.atualizar('projeto_riscos', { id: x.id }, patch);
                    return (
                      <tr key={x.id} className={cx('border-t border-borda', x.status === 'fechado' && 'opacity-50')}>
                        <td className="p-1"><CampoLinha valor={x.descricao} desabilitado={!pode} salvar={async (v) => { if (!v.trim()) throw new Error('Descreva o risco.'); await up({ descricao: v.trim() }); }} /></td>
                        <td className="w-24 p-1"><CampoLinha tipo="select" valor={x.probabilidade} opcoes={OPC_PROB} desabilitado={!pode} salvar={(v) => up({ probabilidade: v as NivelRisco3 })} /></td>
                        <td className="w-24 p-1"><CampoLinha tipo="select" valor={x.impacto} opcoes={OPC_IMP} desabilitado={!pode} salvar={(v) => up({ impacto: v as ImpactoRisco })} /></td>
                        <td className="w-20 p-1"><span className="inline-flex items-center gap-1.5 text-xs font-medium"><i className="h-2.5 w-2.5 rounded-full" style={{ background: COR_NIVEL[nivel] }} />{nivel}</span></td>
                        <td className="w-28 p-1"><CampoLinha tipo="select" valor={x.resposta} opcoes={OPC_RESP} desabilitado={!pode} salvar={(v) => up({ resposta: v as typeof x.resposta })} /></td>
                        <td className="min-w-[12rem] p-1"><CampoLinha valor={x.acao ?? ''} desabilitado={!pode} placeholder="Ação de resposta" salvar={(v) => up({ acao: v.trim() || null })} /></td>
                        <td className="w-36 p-1"><CampoLinha tipo="select" valor={x.responsavel_id ?? ''} opcoes={pessoas} desabilitado={!pode} salvar={(v) => up({ responsavel_id: v || null })} /></td>
                        <td className="w-24 p-1"><CampoLinha tipo="select" valor={x.status} opcoes={OPC_SIT} desabilitado={!pode} salvar={(v) => up({ status: v as typeof x.status })} /></td>
                        <td className="w-8 p-1">{pode && <BotaoExcluir rotulo={`Excluir risco ${x.descricao}`} onClick={() => confirm(`Excluir o risco "${x.descricao}"?`) && tentar(() => store.remover('projeto_riscos', { id: x.id }))} />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {!riscos.length && <p className="text-sm text-texto-sec">Nenhum risco mapeado ainda.</p>}
            {pode && (
              <form className="mt-2 flex gap-2" onSubmit={(ev) => { ev.preventDefault(); addRisco(); }}>
                <Entrada maxLength={500} value={novoRisco} onChange={(ev) => setNovoRisco(ev.target.value)} placeholder="Novo risco (ex.: Cliente atrasar o envio dos dados)" />
                <Botao type="submit" variante="secundario" className="shrink-0 whitespace-nowrap" disabled={!novoRisco.trim()}><Plus size={15} /> Adicionar risco</Botao>
              </form>
            )}
          </div>
        </div>
      </Secao>

      <Secao n={6} titulo="Investimento e custos" dica="Quanto o projeto pode gastar e quanto já gastou.">
        <Cadeado travado={!temRecurso(plano, 'custosProjeto')}>
          <div className="mb-4 grid gap-4 sm:grid-cols-3">
            <div><p className="text-xs text-texto-sec">Investimento previsto</p>
              {pode ? <CampoLinha valor={p.investimento_previsto == null ? '' : `R$ ${Number(p.investimento_previsto).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} placeholder="R$ 0,00" className="text-lg font-semibold"
                salvar={async (v) => { const x = lerNumero(v); if (x === undefined || (x != null && x < 0)) throw new Error('Valor inválido. Ex.: 8.000'); await atualizarIni({ investimento_previsto: x }); }} />
                : <p className="text-lg font-semibold">{fmtMoeda(p.investimento_previsto)}</p>}</div>
            <div><p className="text-xs text-texto-sec">Realizado</p><p className={cx('text-lg font-semibold', r.estourou && 'text-farol-vermelho')}>{fmtMoeda(r.realizado)}</p></div>
            <div><p className="text-xs text-texto-sec">{r.pctCusto != null ? `${r.pctCusto}% do previsto` : 'Sem previsto'}</p>
              {r.pctCusto != null && <BarraProgresso pct={r.pctCusto} cor={r.estourou ? '#E03131' : '#3B5BDB'} />}
              {r.estourou && <p className="mt-1 text-xs text-farol-vermelho">Passou do previsto em {fmtMoeda(r.realizado - (p.investimento_previsto ?? 0))}.</p>}</div>
          </div>
          {custos.length > 0 && (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-texto-sec"><tr><th className="p-1.5">Data</th><th className="p-1.5">Categoria</th><th className="p-1.5">Descrição</th><th className="p-1.5 text-right">Valor</th><th /></tr></thead>
              <tbody>{custos.map((c) => (
                <tr key={c.id} className="border-t border-borda">
                  <td className="w-28 p-1.5">{fmtData(c.data)}</td><td className="w-36 p-1.5">{c.categoria}</td><td className="p-1.5">{c.descricao}</td>
                  <td className="w-32 p-1.5 text-right tabular-nums">{fmtMoeda(Number(c.valor))}</td>
                  <td className="w-8 p-1">{pode && <BotaoExcluir rotulo={`Excluir custo ${c.descricao}`} onClick={() => confirm(`Excluir o custo "${c.descricao}"?`) && tentar(() => store.remover('projeto_custos', { id: c.id }))} />}</td>
                </tr>))}</tbody>
            </table>
          )}
          {pode && (
            <form className="mt-2 flex flex-wrap gap-2" onSubmit={(ev) => { ev.preventDefault(); addCusto(); }}>
              <Entrada className="!w-40" type="date" aria-label="Data do custo" value={novoCusto.data} onChange={(ev) => setNovoCusto({ ...novoCusto, data: ev.target.value })} />
              <Entrada className="!w-40" list="categorias-custo" maxLength={60} aria-label="Categoria" value={novoCusto.categoria} onChange={(ev) => setNovoCusto({ ...novoCusto, categoria: ev.target.value })} />
              <datalist id="categorias-custo">{CATEGORIAS.map((c) => <option key={c} value={c} />)}</datalist>
              <Entrada className="min-w-[12rem] flex-1" maxLength={300} value={novoCusto.descricao} onChange={(ev) => setNovoCusto({ ...novoCusto, descricao: ev.target.value })} placeholder="Descrição do custo" />
              <Entrada className="!w-32" inputMode="decimal" value={novoCusto.valor} onChange={(ev) => setNovoCusto({ ...novoCusto, valor: ev.target.value })} placeholder="Valor R$" aria-label="Valor" />
              <Botao type="submit" variante="secundario" disabled={!novoCusto.descricao.trim() || !novoCusto.valor.trim()}><Plus size={15} /> Lançar custo</Botao>
            </form>
          )}
        </Cadeado>
      </Secao>
    </div>
  );
}
