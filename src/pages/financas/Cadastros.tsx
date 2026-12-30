import { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Botao, CampoLinha, Campo, Cartao, Entrada, Modal, Selecao, cx, useAviso } from '@/components/ui';
import { GRUPOS, NOME_GRUPO, PLANO_PADRAO, impressao } from '@/domain/financas';
import { hojeISO } from '@/domain/calc';
import { fmtData, fmtMoeda } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { FinanceiroCategoria, FinanceiroDepara, FinanceiroImportacao, FinanceiroLancamento, GrupoFinanceiro } from '@/types/db';

/** Cria o plano de contas padrão da S.I. quando o escopo ainda não tem nenhuma categoria. */
export async function garantirPlano(clienteId: string | null, cats: FinanceiroCategoria[]): Promise<FinanceiroCategoria[]> {
  if (cats.length) return cats;
  const novas: FinanceiroCategoria[] = [];
  for (const c of PLANO_PADRAO) novas.push(await store.inserir('financeiro_categorias', { cliente_id: clienteId, nome: c.nome, grupo: c.grupo }));
  return novas;
}

function SelecaoCategoria({ cats, valor, mudar, desabilitado, tipo }: { cats: FinanceiroCategoria[]; valor: string | null; mudar: (v: string | null) => void; desabilitado?: boolean; tipo?: 'receita' | 'despesa' }) {
  const grupos = GRUPOS.filter((g) => !tipo || g.tipo === 'ambos' || g.tipo === tipo).map((g) => ({ g, cs: cats.filter((c) => c.grupo === g.id) })).filter((x) => x.cs.length);
  return (
    <select disabled={desabilitado} value={valor ?? ''} onChange={(e) => mudar(e.target.value || null)} aria-label="Categoria"
      className={cx('w-full max-w-[16rem] rounded-lg border px-2 py-1 text-sm disabled:bg-fundo', valor ? 'border-borda' : 'border-amber-400 bg-amber-50')}>
      <option value="">— sem categoria —</option>
      {grupos.map(({ g, cs }) => <optgroup key={g.id} label={g.nome}>{cs.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
    </select>
  );
}

// ---------------------------------------------------------------------
export function ListaLancamentos({ lancs, cats, editavel, clienteId, ano }: { lancs: FinanceiroLancamento[]; cats: FinanceiroCategoria[]; editavel: boolean; clienteId: string | null; ano: number }) {
  const { erro, feito } = useAviso();
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<'' | 'receita' | 'despesa'>('');
  const [status, setStatus] = useState<'' | FinanceiroLancamento['status']>('');
  const [semCat, setSemCat] = useState(false);
  const [doAno, setDoAno] = useState(true);
  const [novo, setNovo] = useState(false);
  const [limite, setLimite] = useState(200);
  const lista = useMemo(() => lancs.filter((l) => (!tipo || l.tipo === tipo) && (!status || l.status === status) && (!semCat || !l.categoria_id)
    && (!doAno || (l.competencia ?? l.vencimento ?? l.pagamento ?? '').startsWith(String(ano)))
    && (!busca || `${l.descricao} ${l.pessoa ?? ''} ${l.categoria_origem ?? ''} ${l.documento ?? ''}`.toLowerCase().includes(busca.toLowerCase())))
    .sort((a, b) => (b.competencia ?? b.vencimento ?? b.pagamento ?? '').localeCompare(a.competencia ?? a.vencimento ?? a.pagamento ?? '')), [lancs, tipo, status, semCat, doAno, ano, busca]);
  const mudar = (l: FinanceiroLancamento, p: Partial<FinanceiroLancamento>) => store.atualizar('financeiro_lancamentos', { id: l.id }, { ...p, atualizado_em: new Date().toISOString() }).catch((e) => erro(textoErro(e)));
  /** Classificar um igual = classificar todos com a mesma categoria do arquivo (e lembrar para as próximas importações). */
  const classificar = async (l: FinanceiroLancamento, cid: string | null) => {
    await mudar(l, { categoria_id: cid });
    if (!cid || !l.categoria_origem) return;
    const iguais = lancs.filter((x) => x.id !== l.id && !x.categoria_id && x.categoria_origem === l.categoria_origem);
    if (iguais.length && confirm(`Aplicar a mesma categoria aos outros ${iguais.length} lançamentos com "${l.categoria_origem}" e lembrar nas próximas importações?`)) {
      for (const x of iguais) await mudar(x, { categoria_id: cid });
      await store.inserir('financeiro_depara', { cliente_id: clienteId, origem: l.categoria_origem, categoria_id: cid }).catch(() => undefined);
      feito(`${iguais.length + 1} lançamentos classificados.`);
    }
  };
  const total = (t: 'receita' | 'despesa') => lista.filter((l) => l.tipo === t && l.status !== 'cancelado').reduce((s, l) => s + Number(l.valor), 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative"><Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" /><Entrada className="!w-64 pl-8" placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
        <Selecao className="!w-auto" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}><option value="">Receitas e despesas</option><option value="receita">Receitas</option><option value="despesa">Despesas</option></Selecao>
        <Selecao className="!w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="">Todas as situações</option><option value="aberto">Em aberto</option><option value="pago">Pago</option><option value="cancelado">Cancelado</option></Selecao>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={semCat} onChange={(e) => setSemCat(e.target.checked)} />Só sem categoria</label>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={doAno} onChange={(e) => setDoAno(e.target.checked)} />Só {ano}</label>
        {editavel && <Botao className="ml-auto" onClick={() => setNovo(true)}><Plus size={15} className="mr-1 inline" />Novo lançamento</Botao>}
      </div>
      <p className="text-sm text-texto-sec">{lista.length} lançamentos · receitas {fmtMoeda(total('receita'))} · despesas {fmtMoeda(total('despesa'))}</p>
      <Cartao className="!p-0 overflow-x-auto">
        <table className="w-full min-w-[1000px] text-sm">
          <thead><tr className="bg-fundo text-xs text-texto-sec">{['Competência', 'Descrição', 'Pessoa', 'Categoria no arquivo', 'Categoria', 'Situação', 'Valor', ''].map((h, i) => <th key={i} className={cx('px-3 py-2', h === 'Valor' ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
          <tbody>
            {lista.slice(0, limite).map((l) => (
              <tr key={l.id} className={cx('border-t border-borda', l.status === 'cancelado' && 'text-texto-sec line-through')}>
                <td className="whitespace-nowrap px-3 py-1.5">{fmtData(l.competencia ?? l.vencimento ?? l.pagamento)}</td>
                <td className="px-3 py-1.5">{l.descricao}{l.documento && <span className="ml-1 text-xs text-texto-sec">#{l.documento}</span>}</td>
                <td className="px-3 py-1.5 text-texto-sec">{l.pessoa ?? '—'}</td>
                <td className="px-3 py-1.5 text-texto-sec">{l.categoria_origem ?? '—'}</td>
                <td className="px-3 py-1.5"><SelecaoCategoria cats={cats} valor={l.categoria_id} tipo={l.tipo} desabilitado={!editavel} mudar={(v) => classificar(l, v)} /></td>
                <td className="px-3 py-1.5">
                  {editavel
                    ? <select value={l.status} aria-label="Situação" className="rounded-lg border border-borda px-2 py-1 text-sm"
                        onChange={(e) => { const s = e.target.value as FinanceiroLancamento['status']; void mudar(l, { status: s, pagamento: s === 'pago' ? l.pagamento ?? hojeISO() : s === 'aberto' ? null : l.pagamento }); }}>
                        <option value="aberto">Em aberto</option><option value="pago">Pago</option><option value="cancelado">Cancelado</option>
                      </select>
                    : { aberto: 'Em aberto', pago: `Pago ${fmtData(l.pagamento)}`, cancelado: 'Cancelado' }[l.status]}
                </td>
                <td className={cx('whitespace-nowrap px-3 py-1.5 text-right tabular-nums', l.tipo === 'despesa' ? 'text-[#7048E8]' : 'text-green-700')}>{l.tipo === 'despesa' ? '−' : '+'}{fmtMoeda(Number(l.valor))}</td>
                <td className="px-2 py-1.5">{editavel && <button type="button" aria-label="Apagar lançamento" className="rounded p-1 text-texto-sec hover:text-red-700"
                  onClick={() => confirm(`Apagar "${l.descricao}"?`) && store.remover('financeiro_lancamentos', { id: l.id }).catch((e) => erro(textoErro(e)))}><Trash2 size={14} /></button>}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={8} className="px-3 py-6 text-center text-texto-sec">Nenhum lançamento com esses filtros.</td></tr>}
          </tbody>
        </table>
        {lista.length > limite && <div className="border-t border-borda p-2 text-center"><button type="button" className="text-sm text-primary hover:underline" onClick={() => setLimite((x) => x + 500)}>Mostrar mais ({lista.length - limite} restantes)</button></div>}
      </Cartao>
      {novo && <NovoLancamento cats={cats} clienteId={clienteId} onFechar={() => setNovo(false)} />}
    </div>
  );
}

function NovoLancamento({ cats, clienteId, onFechar }: { cats: FinanceiroCategoria[]; clienteId: string | null; onFechar: () => void }) {
  const { erro, feito } = useAviso();
  const [f, setF] = useState({ tipo: 'despesa' as 'receita' | 'despesa', descricao: '', valor: '', competencia: hojeISO(), vencimento: '', pagamento: '', categoria_id: null as string | null, pessoa: '' });
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = Number(f.valor.replace(/\./g, '').replace(',', '.'));
    if (!(valor > 0)) return erro('Informe um valor maior que zero.');
    try {
      await store.inserir('financeiro_lancamentos', {
        cliente_id: clienteId, tipo: f.tipo, descricao: f.descricao.trim().slice(0, 300), valor: Math.round(valor * 100) / 100,
        competencia: f.competencia || null, vencimento: f.vencimento || null, pagamento: f.pagamento || null, status: f.pagamento ? 'pago' : 'aberto',
        categoria_id: f.categoria_id, pessoa: f.pessoa.trim().slice(0, 150) || null, chave: `manual:${impressao(`${Date.now()}${Math.random()}`)}`,
      });
      feito('Lançamento criado.'); onFechar();
    } catch (er) { erro(textoErro(er)); }
  };
  return (
    <Modal titulo="Novo lançamento" aberto onFechar={onFechar}>
      <form onSubmit={salvar} className="grid gap-3">
        <div className="flex gap-4 text-sm">{(['despesa', 'receita'] as const).map((t) => <label key={t} className="flex items-center gap-1.5"><input type="radio" checked={f.tipo === t} onChange={() => setF({ ...f, tipo: t, categoria_id: null })} />{t === 'despesa' ? 'Despesa' : 'Receita'}</label>)}</div>
        <Campo rotulo="Descrição" obrigatorio><Entrada required maxLength={300} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Valor (R$)" obrigatorio><Entrada required inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} placeholder="0,00" /></Campo>
          <Campo rotulo="Competência"><Entrada type="date" value={f.competencia} onChange={(e) => setF({ ...f, competencia: e.target.value })} /></Campo>
          <Campo rotulo="Vencimento"><Entrada type="date" value={f.vencimento} onChange={(e) => setF({ ...f, vencimento: e.target.value })} /></Campo>
          <Campo rotulo="Pago/recebido em" ajuda="Deixe vazio se ainda está em aberto."><Entrada type="date" value={f.pagamento} onChange={(e) => setF({ ...f, pagamento: e.target.value })} /></Campo>
          <Campo rotulo={f.tipo === 'despesa' ? 'Fornecedor' : 'Cliente'}><Entrada maxLength={150} value={f.pessoa} onChange={(e) => setF({ ...f, pessoa: e.target.value })} /></Campo>
          <Campo rotulo="Categoria"><SelecaoCategoria cats={cats} tipo={f.tipo} valor={f.categoria_id} mudar={(v) => setF({ ...f, categoria_id: v })} /></Campo>
        </div>
        <div className="flex justify-end gap-2"><Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao type="submit" disabled={!f.descricao.trim() || !f.valor}>Salvar</Botao></div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------
export function PlanoContas({ cats, deparas, lancs, editavel, clienteId }: { cats: FinanceiroCategoria[]; deparas: FinanceiroDepara[]; lancs: FinanceiroLancamento[]; editavel: boolean; clienteId: string | null }) {
  const { erro, feito } = useAviso();
  const [nova, setNova] = useState({ nome: '', grupo: 'administrativas' as GrupoFinanceiro });
  const uso = (id: string) => lancs.filter((l) => l.categoria_id === id).length;
  const criarPadrao = async () => { try { await garantirPlano(clienteId, cats); feito('Plano de contas padrão da S.I. criado.'); } catch (e) { erro(textoErro(e)); } };
  const adicionar = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await store.inserir('financeiro_categorias', { cliente_id: clienteId, nome: nova.nome.trim().slice(0, 120), grupo: nova.grupo }); setNova({ ...nova, nome: '' }); }
    catch (er) { erro(textoErro(er)); }
  };
  if (!cats.length) return (
    <Cartao className="max-w-xl text-center text-sm">
      <p className="mb-3 text-texto-sec">Ainda não há plano de contas. Comece pelo plano padrão da S.I. (27 categorias organizadas como a DRE) e ajuste depois.</p>
      {editavel && <Botao onClick={criarPadrao}>Criar plano de contas padrão</Botao>}
    </Cartao>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-3">
        {editavel && (
          <form onSubmit={adicionar} className="flex flex-wrap gap-2">
            <Entrada className="!w-64" required maxLength={120} placeholder="Nova categoria" value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
            <Selecao className="!w-auto" value={nova.grupo} onChange={(e) => setNova({ ...nova, grupo: e.target.value as GrupoFinanceiro })}>{GRUPOS.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</Selecao>
            <Botao type="submit" disabled={!nova.nome.trim()}><Plus size={15} className="mr-1 inline" />Adicionar</Botao>
          </form>
        )}
        {GRUPOS.map((g) => {
          const cs = cats.filter((c) => c.grupo === g.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
          if (!cs.length) return null;
          return (
            <Cartao key={g.id} className={cx(!g.naDre && 'bg-fundo')}>
              <h3 className="mb-1 font-semibold text-marinho">{g.nome}</h3>
              {cs.map((c) => (
                <div key={c.id} className="flex items-center gap-2 border-t border-borda py-1 text-sm first:border-0">
                  <div className="flex-1">{editavel ? <CampoLinha valor={c.nome} salvar={async (v) => { await store.atualizar('financeiro_categorias', { id: c.id }, { nome: v.trim() || c.nome }); }} /> : c.nome}</div>
                  <span className="text-xs text-texto-sec">{uso(c.id)} lanç.</span>
                  {editavel && <select aria-label="Grupo" value={c.grupo} className="rounded border border-borda px-1 py-0.5 text-xs" onChange={(e) => store.atualizar('financeiro_categorias', { id: c.id }, { grupo: e.target.value as GrupoFinanceiro }).catch((er) => erro(textoErro(er)))}>
                    {GRUPOS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select>}
                  {editavel && <button type="button" aria-label="Apagar categoria" className="rounded p-1 text-texto-sec hover:text-red-700"
                    onClick={() => confirm(`Apagar "${c.nome}"? ${uso(c.id)} lançamentos ficam sem categoria.`) && store.remover('financeiro_categorias', { id: c.id }).catch((e) => erro(textoErro(e)))}><Trash2 size={14} /></button>}
                </div>
              ))}
            </Cartao>
          );
        })}
      </div>
      <Cartao className="h-fit">
        <h3 className="mb-1 font-semibold">De-para do arquivo</h3>
        <p className="mb-2 text-xs text-texto-sec">Categoria escrita no sistema do cliente → categoria do plano. Usado a cada importação.</p>
        {deparas.sort((a, b) => a.origem.localeCompare(b.origem, 'pt-BR')).map((d) => (
          <div key={d.id} className="flex items-center gap-2 border-t border-borda py-1 text-sm">
            <span className="flex-1"><b>{d.origem}</b> → {cats.find((c) => c.id === d.categoria_id)?.nome ?? '—'}<span className="block text-xs text-texto-sec">{NOME_GRUPO[cats.find((c) => c.id === d.categoria_id)?.grupo ?? 'administrativas']}</span></span>
            {editavel && <button type="button" aria-label="Remover de-para" className="rounded p-1 text-texto-sec hover:text-red-700" onClick={() => store.remover('financeiro_depara', { id: d.id }).catch((e) => erro(textoErro(e)))}><Trash2 size={14} /></button>}
          </div>
        ))}
        {!deparas.length && <p className="text-sm text-texto-sec">Nenhum ainda. É criado quando você liga as categorias na importação.</p>}
      </Cartao>
    </div>
  );
}

// ---------------------------------------------------------------------
export function HistoricoImportacoes({ imps, lancs, editavel }: { imps: FinanceiroImportacao[]; lancs: FinanceiroLancamento[]; editavel: boolean }) {
  const { erro, feito } = useAviso();
  const apagar = async (i: FinanceiroImportacao) => {
    const deste = lancs.filter((l) => l.importacao_id === i.id);
    if (!confirm(`Apagar a importação "${i.arquivo}" e os ${deste.length} lançamentos que ela trouxe ou atualizou por último?`)) return;
    try { await store.remover('financeiro_lancamentos', { importacao_id: i.id }); await store.remover('financeiro_importacoes', { id: i.id }); feito('Importação desfeita.'); }
    catch (e) { erro(textoErro(e)); }
  };
  const lista = [...imps].sort((a, b) => b.criado_em.localeCompare(a.criado_em));
  if (!lista.length) return null;
  return (
    <Cartao className="!p-0 overflow-x-auto">
      <h3 className="border-b border-borda p-3 font-semibold">Importações feitas</h3>
      <table className="w-full min-w-[700px] text-sm">
        <thead><tr className="bg-fundo text-xs text-texto-sec">{['Quando', 'Arquivo', 'Novos', 'Atualizados', 'Rejeitados', ''].map((h, i) => <th key={i} className={cx('px-3 py-2', i >= 2 && i <= 4 ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
        <tbody>
          {lista.map((i) => (
            <tr key={i.id} className="border-t border-borda">
              <td className="whitespace-nowrap px-3 py-1.5">{new Date(i.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
              <td className="px-3 py-1.5">{i.arquivo}</td>
              <td className="px-3 py-1.5 text-right">{i.inseridos}</td><td className="px-3 py-1.5 text-right">{i.atualizados}</td>
              <td className={cx('px-3 py-1.5 text-right', i.rejeitados > 0 && 'text-red-700')} title={i.erros.slice(0, 10).map((e) => `Linha ${e.linha}: ${e.motivo}`).join('\n')}>{i.rejeitados}</td>
              <td className="px-3 py-1.5 text-right">{editavel && <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => apagar(i)}>Desfazer</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Cartao>
  );
}
