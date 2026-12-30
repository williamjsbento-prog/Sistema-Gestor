import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList, Plus, Trash2 } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { Botao, CampoLinha, Cartao, Entrada, TextoSalvo, cx, useAviso } from '@/components/ui';
import { AREAS_RAIOX } from '@/domain/raioX';
import { podeCriarNoSetor } from '@/domain/permissions';
import { proximoCodigo } from '@/domain/projetos';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { ConsultoriaAchado, ConsultoriaExpectativa } from '@/types/db';

export const PRIORIDADE_ACHADO: Record<ConsultoriaAchado['prioridade'], { nome: string; cor: string }> = {
  alta: { nome: 'Alta', cor: 'bg-red-100 text-red-800' }, media: { nome: 'Média', cor: 'bg-amber-100 text-amber-800' }, baixa: { nome: 'Baixa', cor: 'bg-gray-100 text-texto-sec' },
};
export const STATUS_ACHADO: Record<ConsultoriaAchado['status'], string> = { aberto: 'Aberto', em_plano: 'Em plano de ação', resolvido: 'Resolvido' };
export const SITUACAO_EXP: Record<ConsultoriaExpectativa['situacao'], { nome: string; cor: string }> = {
  pendente: { nome: 'Em andamento', cor: 'bg-gray-100 text-texto-sec' }, atingida: { nome: 'Atingida', cor: 'bg-green-100 text-green-800' },
  parcial: { nome: 'Parcial', cor: 'bg-amber-100 text-amber-800' }, nao_atingida: { nome: 'Não atingida', cor: 'bg-red-100 text-red-800' },
};
/** Perguntas de alinhamento (reunião inicial do PDF da S.I.). */
export const PERGUNTAS_EXPECTATIVA = [
  'Qual é o principal problema que a empresa quer resolver com a consultoria?',
  'O que precisa ter mudado para vocês considerarem a consultoria um sucesso?',
  'Em quanto tempo esperam ver os primeiros resultados?',
  'Qual número (indicador) vai mostrar que melhorou?',
  'Quem decide e quem vai participar do lado da empresa?',
  'Quanto tempo por semana a equipe consegue dedicar?',
  'O que já foi tentado e não funcionou?',
  'O que não pode acontecer durante o trabalho (limites e riscos)?',
];

const Pilula = ({ texto, cor }: { texto: string; cor: string }) => <span className={cx('whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', cor)}>{texto}</span>;
const nomeArea = (c: string | null) => AREAS_RAIOX.find((a) => a.codigo === c)?.nome ?? 'Geral';
const ordemPrioridade = { alta: 0, media: 1, baixa: 2 };

// ---------------------------------------------------------------------
export function ListaAchados({ clienteId, achados, editavel, modoCliente }: { clienteId: string; achados: ConsultoriaAchado[]; editavel: boolean; modoCliente?: boolean }) {
  const { erro } = useAviso();
  const [novo, setNovo] = useState('');
  const lista = [...achados].sort((a, b) => ordemPrioridade[a.prioridade] - ordemPrioridade[b.prioridade] || a.criado_em.localeCompare(b.criado_em));
  const mudar = (a: ConsultoriaAchado, p: Partial<ConsultoriaAchado>) => store.atualizar('consultoria_achados', { id: a.id }, p).catch((e) => erro(textoErro(e)));
  const adicionar = async () => {
    if (!novo.trim()) return;
    try { await store.inserir('consultoria_achados', { cliente_id: clienteId, titulo: novo.trim().slice(0, 200) }); setNovo(''); } catch (e) { erro(textoErro(e)); }
  };
  return (
    <div className="space-y-3">
      {editavel && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void adicionar(); }}>
          <Entrada className="flex-1" maxLength={200} value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="Novo achado (ex.: Não existe fluxo de caixa)" />
          <Botao type="submit" disabled={!novo.trim()}><Plus size={15} className="mr-1 inline" />Adicionar achado</Botao>
        </form>
      )}
      {lista.map((a) => (
        <Cartao key={a.id}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {editavel ? (
              <>
                <div className="min-w-[16rem] flex-1 font-semibold"><CampoLinha valor={a.titulo} salvar={async (v) => { await mudar(a, { titulo: v.trim() || a.titulo }); }} /></div>
                <select aria-label="Área" value={a.area ?? ''} onChange={(e) => mudar(a, { area: e.target.value || null })} className="rounded-lg border border-borda px-2 py-1 text-sm">
                  <option value="">Geral</option>{AREAS_RAIOX.map((x) => <option key={x.codigo} value={x.codigo}>{x.nome}</option>)}
                </select>
                <select aria-label="Prioridade" value={a.prioridade} onChange={(e) => mudar(a, { prioridade: e.target.value as ConsultoriaAchado['prioridade'] })} className="rounded-lg border border-borda px-2 py-1 text-sm">
                  {Object.entries(PRIORIDADE_ACHADO).map(([k, v]) => <option key={k} value={k}>Prioridade {v.nome}</option>)}
                </select>
                <select aria-label="Situação" value={a.status} onChange={(e) => mudar(a, { status: e.target.value as ConsultoriaAchado['status'] })} className="rounded-lg border border-borda px-2 py-1 text-sm">
                  {Object.entries(STATUS_ACHADO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button type="button" aria-label="Apagar achado" className="rounded p-1 text-texto-sec hover:text-red-700"
                  onClick={() => confirm(`Apagar o achado "${a.titulo}"?`) && store.remover('consultoria_achados', { id: a.id }).catch((e) => erro(textoErro(e)))}><Trash2 size={15} /></button>
              </>
            ) : (
              <>
                <h3 className="flex-1 font-semibold text-marinho">{a.titulo}</h3>
                <span className="text-xs text-texto-sec">{nomeArea(a.area)}</span>
                <Pilula texto={`Prioridade ${PRIORIDADE_ACHADO[a.prioridade].nome}`} cor={PRIORIDADE_ACHADO[a.prioridade].cor} />
                <Pilula texto={STATUS_ACHADO[a.status]} cor="bg-lavanda text-primary" />
              </>
            )}
          </div>
          <div className="grid gap-3 text-sm md:grid-cols-2">
            {(['situacao', 'evidencia', 'impacto', 'recomendacao'] as const).map((campo) => {
              const rotulo = { situacao: 'Situação atual', evidencia: 'Evidência', impacto: 'Impacto no negócio', recomendacao: 'Recomendação' }[campo];
              return (
                <div key={campo}>
                  <p className="mb-0.5 text-xs font-medium text-texto-sec">{rotulo}</p>
                  {editavel
                    ? <TextoSalvo key={`${a.id}-${campo}`} rows={2} maxLength={2000} valor={a[campo] ?? ''} salvar={async (v) => { await mudar(a, { [campo]: v.trim() || null }); }} />
                    : <p className="whitespace-pre-wrap">{a[campo] || '—'}</p>}
                </div>
              );
            })}
          </div>
          {(a.cliente_plano_codigo || modoCliente) && (
            <div className="mt-3 flex items-center gap-2 border-t border-borda pt-2 text-sm">
              {a.cliente_iniciativa_id
                ? modoCliente
                  ? <Link to={`/planos/${a.cliente_iniciativa_id}`} className="font-medium text-primary hover:underline">Plano {a.cliente_plano_codigo} criado →</Link>
                  : <span className="text-green-700">O cliente criou o plano {a.cliente_plano_codigo} no Gestor dele.</span>
                : modoCliente && <CriarPlano a={a} />}
            </div>
          )}
        </Cartao>
      ))}
      {!lista.length && <Cartao className="text-center text-sm text-texto-sec">{editavel ? 'Nenhum achado ainda. Registre o que encontrou ou use "Virar achado" nas prioridades do Raio-X.' : 'A consultoria ainda não registrou achados.'}</Cartao>}
    </div>
  );
}

/** Lado do cliente: cria o plano de ação no Gestor dele e avisa a consultoria. */
function CriarPlano({ a }: { a: ConsultoriaAchado }) {
  const { eu } = useEu();
  const { erro, feito } = useAviso();
  const ir = useNavigate();
  const [ocupado, setOcupado] = useState(false);
  if (!podeCriarNoSetor(eu, null) && eu.perfil !== 'gestor') return <span className="text-texto-sec">Peça ao Administrador ou a um Gestor para criar o plano.</span>;
  const criar = async () => {
    setOcupado(true);
    try {
      const codigos = (await store.listar('iniciativas')).map((i) => i.codigo);
      const plano = await store.inserir('iniciativas', {
        tipo: 'plano', codigo: proximoCodigo(codigos, 'PA'), nome: a.titulo.slice(0, 200),
        objetivo_problema: [a.situacao, a.impacto].filter(Boolean).join('\n\n') || a.titulo,
        setor_id: eu.perfil === 'admin' ? null : eu.setor_id, responsavel_id: eu.id,
        observacoes: `Criado a partir de um achado da consultoria.${a.recomendacao ? `\nRecomendação: ${a.recomendacao}` : ''}`.slice(0, 2000),
      });
      if (a.recomendacao) await store.inserir('acoes', { iniciativa_id: plano.id, o_que: a.recomendacao.slice(0, 500), responsavel_id: eu.id, ordem: 0 });
      await store.rpc('consultoria_marcar_plano', { p_achado: a.id, p_iniciativa: plano.id });
      feito('Plano de ação criado.'); ir(`/planos/${plano.id}`);
    } catch (e) { erro(textoErro(e)); setOcupado(false); }
  };
  return <Botao variante="secundario" disabled={ocupado} onClick={criar}><ClipboardList size={15} className="mr-1 inline" />Criar plano de ação a partir deste achado</Botao>;
}

// ---------------------------------------------------------------------
export function ListaExpectativas({ clienteId, exps, editavel, modoCliente }: { clienteId: string; exps: ConsultoriaExpectativa[]; editavel: boolean; modoCliente?: boolean }) {
  const { eu } = useEu();
  const { erro } = useAviso();
  const { dados: kpis } = useTabela('kpis');
  const [nova, setNova] = useState('');
  const lista = [...exps].sort((a, b) => a.ordem - b.ordem);
  const mudar = (x: ConsultoriaExpectativa, p: Partial<ConsultoriaExpectativa>) => store.atualizar('consultoria_expectativas', { id: x.id }, p).catch((e) => erro(textoErro(e)));
  const inserir = async (perguntas: string[]) => {
    try { for (const [i, pergunta] of perguntas.entries()) await store.inserir('consultoria_expectativas', { cliente_id: clienteId, pergunta, ordem: lista.length + i }); }
    catch (e) { erro(textoErro(e)); }
  };
  return (
    <div className="space-y-3">
      {editavel && (
        <div className="flex flex-wrap gap-2">
          <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); if (nova.trim()) void inserir([nova.trim().slice(0, 300)]).then(() => setNova('')); }}>
            <Entrada className="flex-1" maxLength={300} value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Nova pergunta de alinhamento" />
            <Botao type="submit" disabled={!nova.trim()}><Plus size={15} className="mr-1 inline" />Adicionar</Botao>
          </form>
          {!lista.length && <Botao variante="secundario" onClick={() => inserir(PERGUNTAS_EXPECTATIVA)}>Usar as 8 perguntas padrão</Botao>}
        </div>
      )}
      {lista.map((x, i) => (
        <Cartao key={x.id}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-semibold text-marinho">{i + 1}.</span>
            <div className="min-w-[16rem] flex-1 font-medium">
              {editavel ? <CampoLinha valor={x.pergunta} salvar={async (v) => { await mudar(x, { pergunta: v.trim() || x.pergunta }); }} /> : x.pergunta}
            </div>
            {editavel
              ? <select aria-label="Situação" value={x.situacao} onChange={(e) => mudar(x, { situacao: e.target.value as ConsultoriaExpectativa['situacao'] })} className="rounded-lg border border-borda px-2 py-1 text-sm">
                  {Object.entries(SITUACAO_EXP).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
                </select>
              : <Pilula texto={SITUACAO_EXP[x.situacao].nome} cor={SITUACAO_EXP[x.situacao].cor} />}
            {editavel && <button type="button" aria-label="Apagar pergunta" className="rounded p-1 text-texto-sec hover:text-red-700"
              onClick={() => confirm('Apagar esta pergunta?') && store.remover('consultoria_expectativas', { id: x.id }).catch((e) => erro(textoErro(e)))}><Trash2 size={15} /></button>}
          </div>
          <div className="grid gap-3 text-sm md:grid-cols-3">
            {(['resposta', 'como_medir', 'resultado'] as const).map((campo) => {
              const rotulo = { resposta: 'Resposta do cliente', como_medir: 'Como vamos medir', resultado: 'Resultado no encerramento' }[campo];
              return (
                <div key={campo}>
                  <p className="mb-0.5 text-xs font-medium text-texto-sec">{rotulo}</p>
                  {editavel
                    ? <TextoSalvo key={`${x.id}-${campo}`} rows={2} maxLength={campo === 'como_medir' ? 1000 : 2000} valor={x[campo] ?? ''} salvar={async (v) => { await mudar(x, { [campo]: v.trim() || null }); }} />
                    : <p className="whitespace-pre-wrap">{x[campo] || '—'}</p>}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-borda pt-2 text-sm">
            <span className="text-texto-sec">KPI que mede:</span>
            {modoCliente && eu.perfil !== 'leitor'
              ? <select aria-label="KPI que mede" value={x.cliente_kpi_id ?? ''} className="rounded-lg border border-borda px-2 py-1"
                  onChange={(e) => store.rpc('consultoria_ligar_kpi', { p_expectativa: x.id, p_kpi: e.target.value || null }).catch((er) => erro(textoErro(er)))}>
                  <option value="">— escolha um KPI da empresa —</option>{kpis.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
                </select>
              : <span>{x.cliente_kpi_nome ? (modoCliente && x.cliente_kpi_id ? <Link to={`/kpis/${x.cliente_kpi_id}`} className="text-primary hover:underline">{x.cliente_kpi_nome}</Link> : x.cliente_kpi_nome) : <i className="text-texto-sec">{modoCliente ? 'nenhum' : 'o cliente ainda não ligou um KPI'}</i>}</span>}
          </div>
        </Cartao>
      ))}
      {!lista.length && !editavel && <Cartao className="text-center text-sm text-texto-sec">A consultoria ainda não registrou as expectativas.</Cartao>}
    </div>
  );
}
