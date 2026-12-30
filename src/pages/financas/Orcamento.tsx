import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CheckCircle2, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import { useTabela } from '@/hooks/useTabela';
import { useEu } from '@/auth/AuthProvider';
import { Botao, Campo, Cartao, Entrada, Modal, Selecao, cx, useAviso } from '@/components/ui';
import { calcularDre, numeroBr } from '@/domain/financas';
import {
  GRUPOS_ORCAVEIS, compararContas, compararDre, distorcoes, distribuirAnual, dreOrcada, sugerirOrcamento, ultimoMesRealizado,
  type Desvio, type LinhaComparativo,
} from '@/domain/orcamento';
import { fmtMoeda } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { FinanceiroCategoria, FinanceiroLancamento, FinanceiroOrcamento, FinanceiroOrcamentoValor } from '@/types/db';
import { garantirPlano } from './Cadastros';

const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const num = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const legenda = (v: string) => <span className="text-texto">{v}</span>;
const milhar = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : String(Math.round(v)));
const COR_ORCADO = '#3B5BDB';
const COR_REALIZADO = '#0CA678';
type Vista = 'comparar' | 'planejar' | 'distorcoes';

export function PainelOrcamento({ clienteId, editavel, cats, lancs }: { clienteId: string | null; editavel: boolean; cats: FinanceiroCategoria[]; lancs: FinanceiroLancamento[] }) {
  const { empresa } = useEu();
  const { erro, feito } = useAviso();
  const filtro = clienteId ? { cliente_id: clienteId } : { cliente_id: null, empresa_id: empresa.id };
  const { dados: orcs, carregando } = useTabela('financeiro_orcamentos', filtro);
  const { dados: todosValores } = useTabela('financeiro_orcamento_valores', filtro);
  const lista = useMemo(() => [...orcs].sort((a, b) => b.ano - a.ano || a.nome.localeCompare(b.nome, 'pt-BR')), [orcs]);
  const [id, setId] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const orc = lista.find((o) => o.id === id) ?? lista[0];
  const [vista, setVista] = useState<Vista>('comparar');
  useEffect(() => { if (orc) setVista(orc.status === 'aprovado' ? 'comparar' : 'planejar'); }, [orc?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const valores = useMemo(() => todosValores.filter((v) => v.orcamento_id === orc?.id), [todosValores, orc?.id]);
  const aberto = editavel && orc?.status === 'rascunho';

  const mudarStatus = async (status: 'rascunho' | 'aprovado') => {
    if (!orc) return;
    if (status === 'rascunho' && !confirm('Reabrir o orçamento aprovado? Os valores voltam a poder ser alterados (fica registrado na auditoria).')) return;
    try {
      await store.atualizar('financeiro_orcamentos', { id: orc.id }, { status, aprovado_em: status === 'aprovado' ? new Date().toISOString() : null });
      feito(status === 'aprovado' ? 'Orçamento aprovado e travado.' : 'Orçamento reaberto.');
      setVista(status === 'aprovado' ? 'comparar' : 'planejar');
    } catch (e) { erro(textoErro(e)); }
  };
  const excluir = async () => {
    if (!orc || !confirm(`Excluir "${orc.nome}" e todos os valores planejados?`)) return;
    try { await store.remover('financeiro_orcamentos', { id: orc.id }); setId(null); feito('Orçamento excluído.'); } catch (e) { erro(textoErro(e)); }
  };

  if (carregando) return <p className="text-texto-sec">Carregando…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {lista.length > 0 && (
          <Selecao className="!w-auto" aria-label="Orçamento" value={orc?.id ?? ''} onChange={(e) => setId(e.target.value)}>
            {lista.map((o) => <option key={o.id} value={o.id}>{o.nome} ({o.ano}){o.status === 'aprovado' ? ' · aprovado' : ' · rascunho'}</option>)}
          </Selecao>
        )}
        {orc && (
          <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium', orc.status === 'aprovado' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800')}>
            {orc.status === 'aprovado' ? <><Lock size={12} />Aprovado{orc.aprovado_em ? ` em ${new Date(orc.aprovado_em).toLocaleDateString('pt-BR')}` : ''}</> : 'Rascunho: em elaboração'}
          </span>
        )}
        {orc && editavel && (
          <label className="flex items-center gap-1.5 text-sm text-texto-sec">Alertar desvios acima de
            <input type="number" min={0} max={100} step={1} defaultValue={orc.limite_pct} key={orc.id} aria-label="Limite de desvio em %"
              className="w-16 rounded-lg border border-borda px-2 py-1 text-sm"
              onBlur={(e) => { const v = Math.min(100, Math.max(0, Number(e.target.value) || 0)); if (v !== Number(orc.limite_pct)) store.atualizar('financeiro_orcamentos', { id: orc.id }, { limite_pct: v }).catch((er) => erro(textoErro(er))); }} />%
          </label>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {orc && editavel && orc.status === 'rascunho' && <Botao variante="secundario" onClick={() => mudarStatus('aprovado')}><CheckCircle2 size={15} className="mr-1 inline" />Aprovar e travar</Botao>}
          {orc && editavel && orc.status === 'aprovado' && <Botao variante="secundario" onClick={() => mudarStatus('rascunho')}><Unlock size={15} className="mr-1 inline" />Reabrir</Botao>}
          {orc && editavel && <Botao variante="secundario" onClick={excluir} aria-label="Excluir orçamento"><Trash2 size={15} /></Botao>}
          {editavel && <Botao onClick={() => setNovo(true)}><Plus size={15} className="mr-1 inline" />Novo orçamento</Botao>}
        </div>
      </div>

      {!orc && (
        <Cartao className="max-w-2xl text-sm">
          <h3 className="mb-1 text-base font-semibold">Planejamento orçamentário</h3>
          <p className="text-texto-sec">Monte o orçado do próximo ano por conta do plano de contas e mês a mês. Depois, a cada importação, o sistema compara o planejado com o realizado e mostra as distorções.</p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-texto-sec">
            <li>Crie o orçamento do ano. Dá para partir do realizado de um ano anterior + um reajuste.</li>
            <li>Ajuste os valores por conta e por mês.</li>
            <li>Aprove: os valores ficam travados como referência.</li>
            <li>Acompanhe o <b>orçado × realizado</b> e as distorções acima do limite.</li>
          </ol>
          {editavel ? <Botao className="mt-4" onClick={() => setNovo(true)}><Plus size={15} className="mr-1 inline" />Criar o primeiro orçamento</Botao>
            : <p className="mt-3">Ainda não há orçamento.</p>}
        </Cartao>
      )}

      {orc && (
        <>
          <div className="flex rounded-lg border border-borda bg-white p-0.5 w-fit">
            {([['comparar', 'Orçado × realizado'], ['distorcoes', 'Distorções'], ['planejar', aberto ? 'Planejar valores' : 'Valores planejados']] as [Vista, string][]).map(([v, r]) => (
              <button key={v} type="button" onClick={() => setVista(v)} className={cx('rounded-md px-3 py-1.5 text-sm', vista === v ? 'bg-primary text-white' : 'hover:bg-fundo')}>{r}</button>
            ))}
          </div>
          {vista === 'planejar' && <Planejar orc={orc} cats={cats} valores={valores} editavel={!!aberto} />}
          {vista !== 'planejar' && <Comparar orc={orc} cats={cats} valores={valores} lancs={lancs} soDistorcoes={vista === 'distorcoes'} />}
        </>
      )}
      {novo && <NovoOrcamento clienteId={clienteId} cats={cats} lancs={lancs} existentes={orcs} onFechar={() => setNovo(false)} onCriado={(o) => { setId(o); setNovo(false); }} />}
    </div>
  );
}

// ---------------------------------------------------------------------
function NovoOrcamento({ clienteId, cats, lancs, existentes, onFechar, onCriado }: {
  clienteId: string | null; cats: FinanceiroCategoria[]; lancs: FinanceiroLancamento[]; existentes: FinanceiroOrcamento[]; onFechar: () => void; onCriado: (id: string) => void;
}) {
  const { erro, feito } = useAviso();
  const anoAtual = new Date().getFullYear();
  const anosDados = [...new Set(lancs.map((l) => Number((l.competencia ?? l.vencimento ?? l.pagamento ?? '').slice(0, 4))).filter(Boolean))].sort((a, b) => b - a);
  const [f, setF] = useState({ ano: anoAtual + 1, nome: `Orçamento ${anoAtual + 1}`, base: anosDados.length ? 'realizado' : 'vazio', anoBase: anosDados[0] ?? anoAtual, pct: '5', modo: 'sazonal' as 'sazonal' | 'media' });
  const [ocupado, setOcupado] = useState(false);
  const repetido = existentes.some((o) => o.ano === f.ano && o.nome.trim().toLowerCase() === f.nome.trim().toLowerCase());
  const criar = async (e: React.FormEvent) => {
    e.preventDefault(); setOcupado(true);
    try {
      const plano = (await garantirPlano(clienteId, cats)).filter((c) => c.grupo !== 'transferencias');
      const sug = f.base === 'realizado' ? sugerirOrcamento(lancs, plano, f.anoBase, numeroBr(f.pct) ?? 0, f.modo) : new Map<string, number[]>();
      const o = await store.inserir('financeiro_orcamentos', { cliente_id: clienteId, ano: f.ano, nome: f.nome.trim().slice(0, 120), limite_pct: 10 });
      for (const c of plano) await store.inserir('financeiro_orcamento_valores', { cliente_id: clienteId, orcamento_id: o.id, categoria_id: c.id, valores: sug.get(c.id) ?? Array(12).fill(0) });
      feito(sug.size ? `Orçamento criado a partir do realizado de ${f.anoBase} (${sug.size} contas).` : 'Orçamento criado. Preencha os valores.');
      onCriado(o.id);
    } catch (er) { erro(textoErro(er)); } finally { setOcupado(false); }
  };
  return (
    <Modal titulo="Novo orçamento" aberto onFechar={onFechar}>
      <form onSubmit={criar} className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          <Campo rotulo="Ano"><Entrada type="number" min={2000} max={2100} required value={f.ano} onChange={(e) => { const ano = Number(e.target.value); setF({ ...f, ano, nome: f.nome === `Orçamento ${f.ano}` ? `Orçamento ${ano}` : f.nome }); }} /></Campo>
          <Campo rotulo="Nome" ajuda="Ex.: Orçamento 2027, Revisão de julho."><Entrada required maxLength={120} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Campo>
        </div>
        <fieldset className="space-y-2 rounded-lg border border-borda p-3 text-sm">
          <legend className="px-1 font-medium">Ponto de partida</legend>
          <label className="flex items-center gap-2"><input type="radio" checked={f.base === 'vazio'} onChange={() => setF({ ...f, base: 'vazio' })} />Em branco (preencho conta por conta)</label>
          <label className={cx('flex flex-wrap items-center gap-2', !anosDados.length && 'opacity-50')}>
            <input type="radio" disabled={!anosDados.length} checked={f.base === 'realizado'} onChange={() => setF({ ...f, base: 'realizado' })} />Realizado de
            <select className="rounded border border-borda px-1 py-0.5" value={f.anoBase} disabled={f.base !== 'realizado'} onChange={(e) => setF({ ...f, anoBase: Number(e.target.value) })}>
              {anosDados.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            com reajuste de
            <input className="w-16 rounded border border-borda px-1 py-0.5" inputMode="decimal" value={f.pct} disabled={f.base !== 'realizado'} onChange={(e) => setF({ ...f, pct: e.target.value })} aria-label="Reajuste em %" />%
          </label>
          {f.base === 'realizado' && (
            <div className="ml-6 space-y-1 text-texto-sec">
              <label className="flex items-center gap-2"><input type="radio" checked={f.modo === 'sazonal'} onChange={() => setF({ ...f, modo: 'sazonal' })} />Manter a sazonalidade (mês a mês como no ano-base)</label>
              <label className="flex items-center gap-2"><input type="radio" checked={f.modo === 'media'} onChange={() => setF({ ...f, modo: 'media' })} />Usar a média mensal (melhor se o ano-base está incompleto)</label>
            </div>
          )}
        </fieldset>
        {repetido && <p className="text-sm text-red-700">Já existe um orçamento com esse nome em {f.ano}.</p>}
        <div className="flex justify-end gap-2"><Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao type="submit" disabled={ocupado || repetido || !f.nome.trim()}>{ocupado ? 'Criando…' : 'Criar orçamento'}</Botao></div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------
function Planejar({ orc, cats, valores, editavel }: { orc: FinanceiroOrcamento; cats: FinanceiroCategoria[]; valores: FinanceiroOrcamentoValor[]; editavel: boolean }) {
  const { erro } = useAviso();
  const porConta = new Map(valores.map((v) => [v.categoria_id, v]));
  const salvar = async (catId: string, novos: number[]) => {
    const v = porConta.get(catId);
    try {
      if (v) await store.atualizar('financeiro_orcamento_valores', { id: v.id }, { valores: novos, atualizado_em: new Date().toISOString() });
      else await store.inserir('financeiro_orcamento_valores', { cliente_id: orc.cliente_id, orcamento_id: orc.id, categoria_id: catId, valores: novos });
    } catch (e) { erro(textoErro(e)); }
  };
  const dre = useMemo(() => dreOrcada(valores, cats, orc.ano), [valores, cats, orc.ano]);
  const linhaDre = (id: string) => dre.linhas.find((l) => l.id === id);
  const resumo: [string, string][] = [['receita_bruta', 'Receita bruta orçada'], ['operacional', 'Resultado operacional'], ['liquido', 'Lucro líquido orçado']];
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        {resumo.map(([id, r]) => { const t = linhaDre(id)?.total ?? 0; return <Cartao key={id}><p className={cx('text-xl font-semibold tabular-nums', t < 0 && 'text-red-700')}>{fmtMoeda(t)}</p><p className="text-xs text-texto-sec">{r} · {orc.ano}</p></Cartao>; })}
      </div>
      {editavel
        ? <p className="text-sm text-texto-sec">Digite os valores por mês (sempre positivos: entrada nas receitas, saída nas despesas). No <b>Total</b>, o valor é dividido igualmente nos 12 meses. Salva ao sair do campo.</p>
        : <p className="flex items-center gap-1.5 text-sm text-texto-sec"><Lock size={14} />{orc.status === 'aprovado' ? 'Orçamento aprovado: valores travados. Para alterar, reabra.' : 'Somente leitura.'}</p>}
      <Cartao className="!p-0 overflow-x-auto">
        <table className="w-full min-w-[1250px] text-sm tabular-nums">
          <thead><tr className="bg-fundo text-xs text-texto-sec"><th className="sticky left-0 z-10 bg-fundo px-3 py-2 text-left">Conta</th>{MES.map((m) => <th key={m} className="px-1 py-2 text-right">{m}</th>)}<th className="px-3 py-2 text-right">Total</th></tr></thead>
          <tbody>
            {GRUPOS_ORCAVEIS.map((g) => {
              const cs = cats.filter((c) => c.grupo === g.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
              if (!cs.length) return null;
              const sub = Array.from({ length: 12 }, (_, i) => cs.reduce((s, c) => s + (porConta.get(c.id)?.valores[i] ?? 0), 0));
              return [
                <tr key={g.id} className={cx('border-t border-borda font-semibold', g.naDre ? 'bg-lavanda/50 text-marinho' : 'bg-fundo text-texto-sec')}>
                  <td className="sticky left-0 z-10 bg-inherit px-3 py-1.5">{g.nome}</td>
                  {sub.map((x, i) => <td key={i} className="px-1 py-1.5 text-right text-xs">{x ? inteiro.format(x) : '—'}</td>)}
                  <td className="px-3 py-1.5 text-right">{fmtMoeda(sub.reduce((s, x) => s + x, 0))}</td>
                </tr>,
                ...cs.map((c) => <LinhaPlano key={c.id} nome={c.nome} valores={porConta.get(c.id)?.valores ?? Array(12).fill(0)} editavel={editavel} salvar={(v) => salvar(c.id, v)} />),
              ];
            })}
            <tr className="border-t-2 border-borda bg-lavanda font-bold text-marinho">
              <td className="sticky left-0 z-10 bg-inherit px-3 py-2">= Lucro líquido orçado</td>
              {(linhaDre('liquido')?.valores ?? []).map((x, i) => <td key={i} className={cx('px-1 py-2 text-right text-xs', x < 0 && 'text-red-700')}>{inteiro.format(x)}</td>)}
              <td className={cx('px-3 py-2 text-right', (linhaDre('liquido')?.total ?? 0) < 0 && 'text-red-700')}>{fmtMoeda(linhaDre('liquido')?.total ?? 0)}</td>
            </tr>
          </tbody>
        </table>
      </Cartao>
    </div>
  );
}

function LinhaPlano({ nome, valores, editavel, salvar }: { nome: string; valores: number[]; editavel: boolean; salvar: (v: number[]) => void }) {
  const total = valores.reduce((s, x) => s + x, 0);
  const mudar = (i: number, texto: string) => {
    const n = texto.trim() === '' ? 0 : numeroBr(texto);
    if (n == null || n < 0 || n >= 1e12) return false;
    const v = Math.round(n * 100) / 100;
    if (v === valores[i]) return true;
    const novos = [...valores]; novos[i] = v; salvar(novos); return true;
  };
  const mudarTotal = (texto: string) => {
    const n = texto.trim() === '' ? 0 : numeroBr(texto);
    if (n == null || n < 0 || n >= 1e12) return false;
    if (Math.abs(n - total) >= 0.005) salvar(distribuirAnual(Math.round(n * 100) / 100));
    return true;
  };
  return (
    <tr className="border-t border-borda">
      <td className="sticky left-0 z-10 whitespace-nowrap bg-white py-0.5 pl-6 pr-3">{nome}</td>
      {valores.map((x, i) => <td key={i} className="px-0.5 py-0.5"><Celula valor={x} editavel={editavel} rotulo={`${nome} ${MES[i]}`} mudar={(t) => mudar(i, t)} /></td>)}
      <td className="px-1 py-0.5"><Celula valor={total} editavel={editavel} rotulo={`${nome} total anual`} mudar={mudarTotal} forte /></td>
    </tr>
  );
}

function Celula({ valor, editavel, rotulo, mudar, forte }: { valor: number; editavel: boolean; rotulo: string; mudar: (t: string) => boolean; forte?: boolean }) {
  const [texto, setTexto] = useState<string | null>(null);
  const [ruim, setRuim] = useState(false);
  if (!editavel) return <span className={cx('block px-1.5 text-right', forte && 'font-medium')}>{valor ? num.format(valor) : '—'}</span>;
  return (
    <input aria-label={rotulo} inputMode="decimal"
      className={cx('w-full min-w-[5.5rem] rounded border px-1.5 py-1 text-right tabular-nums focus:border-primary focus:outline-none', ruim ? 'border-red-500 bg-red-50' : 'border-transparent hover:border-borda', forte && 'font-medium')}
      value={texto ?? (valor ? num.format(valor) : '')} placeholder="0"
      onFocus={(e) => { setTexto(valor ? num.format(valor) : ''); requestAnimationFrame(() => e.target.select()); }}
      onChange={(e) => { setTexto(e.target.value); setRuim(false); }}
      onBlur={() => { if (texto != null) { const ok = mudar(texto); setRuim(!ok); if (ok) setTexto(null); } }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setTexto(null); setRuim(false); } }} />
  );
}

// ---------------------------------------------------------------------
function Comparar({ orc, cats, valores, lancs, soDistorcoes }: { orc: FinanceiroOrcamento; cats: FinanceiroCategoria[]; valores: FinanceiroOrcamentoValor[]; lancs: FinanceiroLancamento[]; soDistorcoes: boolean }) {
  const ultimo = useMemo(() => ultimoMesRealizado(lancs, orc.ano), [lancs, orc.ano]);
  const [mes, setMes] = useState(ultimo || 12);
  useEffect(() => { setMes(ultimo || 12); }, [ultimo, orc.id]);
  const limite = Number(orc.limite_pct);
  const orcada = useMemo(() => dreOrcada(valores, cats, orc.ano), [valores, cats, orc.ano]);
  const real = useMemo(() => calcularDre(lancs, cats, orc.ano), [lancs, cats, orc.ano]);
  const dre = useMemo(() => compararDre(orcada.linhas.filter((l) => l.tipo !== 'info'), real.linhas, mes, limite), [orcada, real, mes, limite]);
  const contas = useMemo(() => compararContas(valores, cats, lancs, orc.ano, mes, limite), [valores, cats, lancs, orc.ano, mes, limite]);
  const dist = useMemo(() => distorcoes(contas), [contas]);
  const semCategoria = lancs.filter((l) => !l.categoria_id && l.status !== 'cancelado' && (l.competencia ?? l.vencimento ?? l.pagamento ?? '').startsWith(String(orc.ano))).length;
  const liq = (o: typeof orcada) => o.linhas.find((l) => l.id === 'liquido')?.valores ?? [];
  const grafico = MES.map((rotulo, i) => ({ rotulo, Orçado: liq(orcada)[i] ?? 0, Realizado: i < (ultimo || 0) ? liq(real)[i] ?? 0 : null }));

  const seletor = (
    <label className="flex items-center gap-2 text-sm">Acumulado até
      <Selecao className="!w-auto" value={mes} onChange={(e) => setMes(Number(e.target.value))} aria-label="Mês de referência">
        {MES.map((m, i) => <option key={m} value={i + 1}>{m}/{orc.ano}{i + 1 === ultimo ? ' (último com dados)' : ''}</option>)}
      </Selecao>
    </label>
  );
  const aviso = semCategoria > 0 && (
    <p className="flex items-center gap-2 rounded-card border border-amber-300 bg-amber-50 p-3 text-sm"><AlertTriangle size={16} className="shrink-0 text-amber-600" />
      {semCategoria} lançamento{semCategoria === 1 ? '' : 's'} de {orc.ano} sem categoria não entra{semCategoria === 1 ? '' : 'm'} no realizado por conta. Classifique na aba Lançamentos.</p>
  );
  if (!ultimo) return (
    <Cartao className="max-w-2xl text-sm text-texto-sec">
      Ainda não há lançamentos em {orc.ano} para comparar. Importe o realizado em <b>Importar</b>: a comparação aparece aqui automaticamente, mês a mês.
    </Cartao>
  );

  if (soDistorcoes) return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">{seletor}<span className="text-sm text-texto-sec">Contas com desvio desfavorável acima de {limite}% no acumulado (ou gasto sem orçamento).</span></div>
      {aviso}
      {!dist.length
        ? <Cartao className="flex items-center gap-2 text-sm text-green-800"><CheckCircle2 size={18} className="text-green-600" />Nenhuma distorção acima de {limite}% até {MES[mes - 1]}/{orc.ano}.</Cartao>
        : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {dist.map((l) => (
              <Cartao key={l.id} className="border-l-4 border-l-red-500">
                <p className="font-semibold">{l.nome}</p>
                <p className="text-xs text-texto-sec">{GRUPOS_ORCAVEIS.find((g) => g.id === l.grupo)?.nome}</p>
                <p className="mt-2 text-sm">{l.natureza === 'receita' ? 'Abaixo do orçado' : 'Acima do orçado'} em <b className="text-red-700">{fmtMoeda(Math.abs(l.acumulado.desvio))}</b>{l.acumulado.pct != null ? <> ({Math.abs(l.acumulado.pct).toLocaleString('pt-BR')}%)</> : ' (sem orçamento)'}</p>
                <p className="text-xs text-texto-sec">Orçado {fmtMoeda(l.acumulado.orcado)} · realizado {fmtMoeda(l.acumulado.realizado)} até {MES[mes - 1]}</p>
                <p className="mt-1 text-xs text-texto-sec">No mês: {fmtMoeda(l.mes.orcado)} → {fmtMoeda(l.mes.realizado)} · No ano (orçado): {fmtMoeda(l.ano.orcado)}</p>
              </Cartao>
            ))}
          </div>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">{seletor}<span className="text-sm text-texto-sec">Por competência. Verde = favorável; vermelho = desfavorável; ⚠ = acima de {limite}%.</span></div>
      {aviso}
      <Cartao>
        <h3 className="mb-2 font-semibold">Lucro líquido por mês: orçado × realizado</h3>
        <div className="h-56">
          <ResponsiveContainer>
            <BarChart data={grafico} barGap={2} margin={{ top: 4, right: 0, left: -4, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#EEF0F3" />
              <XAxis dataKey="rotulo" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} width={60} tickFormatter={milhar}
                domain={escala(grafico.flatMap((g) => [g.Orçado, g.Realizado ?? 0]))} ticks={marcas(escala(grafico.flatMap((g) => [g.Orçado, g.Realizado ?? 0])))} />
              <ReferenceLine y={0} stroke="#ADB5BD" />
              <Tooltip formatter={(v: number) => fmtMoeda(v)} cursor={{ fill: '#EEF0FF' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} formatter={legenda} />
              <Bar dataKey="Orçado" fill={COR_ORCADO} radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
              <Bar dataKey="Realizado" fill={COR_REALIZADO} radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Cartao>
      <Tabela titulo={`DRE: orçado × realizado (mês de ${MES[mes - 1]} e acumulado)`} mes={mes}
        linhas={dre.map((d) => {
          const o = d.linha, r = d.real;
          return { id: o.id, nome: o.nome, destaque: o.tipo !== 'grupo' ? (o.tipo === 'resultado' ? 2 : 1) : 0, mes: desvioMes(o.valores[mes - 1] ?? 0, r?.valores[mes - 1] ?? 0, limite), acumulado: d.acumulado };
        })} />
      <Tabela titulo="Por conta" mes={mes}
        linhas={GRUPOS_ORCAVEIS.flatMap((g) => contas.filter((c) => c.grupo === g.id).map((c: LinhaComparativo) => ({ id: c.id, nome: c.nome, grupo: g.nome, destaque: 0, mes: c.mes, acumulado: c.acumulado })))} />
    </div>
  );
}
/** Eixo sempre com o zero e com marcas redondas (1, 2, 2,5 ou 5 × 10ⁿ). */
function escala(vs: number[]): [number, number] {
  const lo = Math.min(0, ...vs), hi = Math.max(0, ...vs);
  const passo = passoRedondo((hi - lo) / 4 || 1);
  return [Math.floor(lo / passo) * passo, Math.ceil(hi / passo) * passo];
}
function passoRedondo(x: number) {
  const p = 10 ** Math.floor(Math.log10(x)), n = x / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function marcas([lo, hi]: [number, number]) {
  const passo = passoRedondo((hi - lo) / 4 || 1), out: number[] = [];
  for (let v = lo; v <= hi + passo / 2; v += passo) out.push(Math.round(v));
  return out;
}
/** Na DRE os valores já trazem o sinal (despesa negativa): "maior" é sempre melhor. */
function desvioMes(o: number, r: number, limite: number): Desvio {
  const d = Math.round((r - o) * 100) / 100, pct = o ? Math.round((d / Math.abs(o)) * 1000) / 10 : null;
  const favoravel = d >= 0;
  return { orcado: o, realizado: r, desvio: d, pct, favoravel, alerta: !favoravel && (pct == null ? d !== 0 : Math.abs(pct) > limite) };
}

function Tabela({ titulo, linhas, mes }: { titulo: string; mes: number; linhas: { id: string; nome: string; grupo?: string; destaque: number; mes: Desvio; acumulado: Desvio }[] }) {
  let grupoAnterior: string | undefined;
  const cel = (d: Desvio) => [
    <td key="o" className="px-2 py-1.5 text-right">{num.format(d.orcado)}</td>,
    <td key="r" className="px-2 py-1.5 text-right">{num.format(d.realizado)}</td>,
    <td key="d" className={cx('whitespace-nowrap px-2 py-1.5 text-right font-medium', d.desvio === 0 ? 'text-texto-sec' : d.favoravel ? 'text-green-700' : 'text-red-700')}>
      {d.alerta && <AlertTriangle size={12} className="mr-1 inline text-red-600" aria-label="acima do limite" />}{d.desvio > 0 ? '+' : ''}{num.format(d.desvio)}
    </td>,
    <td key="p" className={cx('px-2 py-1.5 text-right', d.desvio === 0 ? 'text-texto-sec' : d.favoravel ? 'text-green-700' : 'text-red-700')}>{d.pct == null ? '—' : `${d.pct > 0 ? '+' : ''}${d.pct.toLocaleString('pt-BR')}%`}</td>,
  ];
  return (
    <Cartao className="!p-0 overflow-x-auto">
      <h3 className="border-b border-borda p-3 font-semibold">{titulo}</h3>
      <table className="w-full min-w-[1000px] text-sm tabular-nums">
        <thead>
          <tr className="bg-fundo text-xs text-texto-sec"><th rowSpan={2} className="px-3 py-1 text-left align-bottom">Linha</th><th colSpan={4} className="border-l border-borda px-2 py-1">{MES[mes - 1]}</th><th colSpan={4} className="border-l border-borda px-2 py-1">Acumulado Jan–{MES[mes - 1]}</th></tr>
          <tr className="bg-fundo text-xs text-texto-sec">{[0, 1].flatMap((k) => ['Orçado', 'Realizado', 'Desvio R$', 'Desvio %'].map((h, i) => <th key={`${k}${h}`} className={cx('px-2 py-1 text-right', i === 0 && 'border-l border-borda')}>{h}</th>))}</tr>
        </thead>
        <tbody>
          {linhas.map((l) => {
            const novoGrupo = l.grupo && l.grupo !== grupoAnterior; grupoAnterior = l.grupo;
            return [
              novoGrupo && <tr key={`g${l.id}`} className="bg-fundo"><td colSpan={9} className="px-3 py-1 text-xs font-semibold text-marinho">{l.grupo}</td></tr>,
              <tr key={l.id} className={cx('border-t border-borda', l.destaque === 1 && 'bg-lavanda/50 font-semibold', l.destaque === 2 && 'bg-lavanda font-bold text-marinho')}>
                <td className={cx('whitespace-nowrap px-3 py-1.5', l.grupo && 'pl-6')}>{l.nome}</td>{cel(l.mes)}{cel(l.acumulado)}
              </tr>,
            ];
          })}
          {!linhas.length && <tr><td colSpan={9} className="px-3 py-6 text-center text-texto-sec">Sem valores.</td></tr>}
        </tbody>
      </table>
    </Cartao>
  );
}
