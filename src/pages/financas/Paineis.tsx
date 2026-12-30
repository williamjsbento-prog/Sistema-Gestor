import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Download, Search } from 'lucide-react';
import { Botao, Cartao, Entrada, cx, useAviso } from '@/components/ui';
import { analisarClientes, calcularDre, calcularFluxo, faixaVencimento, NOME_FAIXA, type Faixa } from '@/domain/financas';
import { listaMestraCsv } from '@/domain/documentos';
import { hojeISO } from '@/domain/calc';
import { fmtData, fmtMoeda, fmtPct } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { FinanceiroCategoria, FinanceiroLancamento } from '@/types/db';

export const COR_RECEITA = '#0CA678';
export const COR_DESPESA = '#7048E8';
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const milhar = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)} mil` : String(Math.round(v)));
const num = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const legenda = (v: string) => <span className="text-texto">{v}</span>;
const cor = (v: number) => (v < 0 ? 'text-red-700' : '');

export interface PropsPainel { lancs: FinanceiroLancamento[]; cats: FinanceiroCategoria[]; ano: number; editavel: boolean; irPara?: (aba: string) => void }

function baixar(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); URL.revokeObjectURL(url);
}
const n2 = (v: number) => v.toFixed(2).replace('.', ',');

// ---------------------------------------------------------------------
export function VisaoGeral({ lancs, cats, ano, irPara }: PropsPainel) {
  const hoje = hojeISO();
  const dre = useMemo(() => calcularDre(lancs, cats, ano), [lancs, cats, ano]);
  const fluxo = useMemo(() => calcularFluxo(lancs, ano), [lancs, ano]);
  const linha = (id: string) => dre.linhas.find((l) => l.id === id);
  const despesasDre = (m: number) => dre.linhas.filter((l) => l.tipo === 'grupo' && l.valores[m] < 0).reduce((s, l) => s - l.valores[m], 0);
  const barras = MES.map((rotulo, i) => ({ rotulo, receitas: (linha('receita_bruta')?.valores[i] ?? 0) + (linha('sem_cat_receita')?.valores[i] ?? 0), despesas: despesasDre(i) }));
  const abertas = lancs.filter((l) => l.status === 'aberto');
  const vencidasPagar = abertas.filter((l) => l.tipo === 'despesa' && l.vencimento && l.vencimento < hoje);
  const vencidasReceber = abertas.filter((l) => l.tipo === 'receita' && l.vencimento && l.vencimento < hoje);
  const semCategoria = lancs.filter((l) => !l.categoria_id && l.status !== 'cancelado').length;
  const soma = (xs: FinanceiroLancamento[]) => xs.reduce((s, l) => s + Number(l.valor), 0);
  const caixa = fluxo.reduce((s, m) => s + m.saldo, 0);
  const cartoes: [string, string, string?][] = [
    ['Receita bruta', fmtMoeda(dre.receitaBruta)],
    ['Lucro líquido', fmtMoeda(dre.lucroLiquido), dre.lucroLiquido < 0 ? 'text-red-700' : 'text-green-700'],
    ['Margem líquida', fmtPct(dre.margemLiquida)],
    ['Geração de caixa (realizado)', fmtMoeda(caixa), caixa < 0 ? 'text-red-700' : ''],
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cartoes.map(([r, v, c]) => <Cartao key={r}><p className={cx('text-2xl font-semibold tabular-nums', c)}>{v}</p><p className="mt-1 text-xs text-texto-sec">{r} · {ano}</p></Cartao>)}
      </div>
      {(semCategoria > 0 || vencidasPagar.length > 0 || vencidasReceber.length > 0) && (
        <div className="grid gap-3 md:grid-cols-3">
          {semCategoria > 0 && <Alerta texto={`${semCategoria} lançamento${semCategoria === 1 ? '' : 's'} sem categoria: a DRE fica incompleta.`} acao="Classificar" onClick={() => irPara?.('lancamentos')} />}
          {vencidasPagar.length > 0 && <Alerta texto={`${vencidasPagar.length} conta${vencidasPagar.length === 1 ? '' : 's'} a pagar vencida${vencidasPagar.length === 1 ? '' : 's'}: ${fmtMoeda(soma(vencidasPagar))}.`} acao="Ver contas" onClick={() => irPara?.('contas')} />}
          {vencidasReceber.length > 0 && <Alerta texto={`${fmtMoeda(soma(vencidasReceber))} a receber já vencido (${vencidasReceber.length}).`} acao="Ver clientes" onClick={() => irPara?.('clientes')} />}
        </div>
      )}
      <Cartao>
        <div className="mb-2 flex items-baseline justify-between"><h3 className="font-semibold">Receitas e despesas por mês (competência)</h3><span className="text-xs text-texto-sec">Despesas = tudo que entra na DRE</span></div>
        <div className="h-64">
          <ResponsiveContainer>
            <BarChart data={barras} barGap={2} margin={{ top: 4, right: 0, left: -4, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#EEF0F3" />
              <XAxis dataKey="rotulo" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} width={60} tickFormatter={milhar} />
              <Tooltip formatter={(v: number) => fmtMoeda(v)} cursor={{ fill: '#EEF0FF' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} formatter={legenda} />
              <Bar dataKey="receitas" name="Receitas" fill={COR_RECEITA} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar dataKey="despesas" name="Despesas" fill={COR_DESPESA} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Cartao>
      <div className="grid gap-3 md:grid-cols-3">
        <Cartao><p className="text-xs text-texto-sec">A pagar em aberto</p><p className="text-xl font-semibold tabular-nums">{fmtMoeda(soma(abertas.filter((l) => l.tipo === 'despesa')))}</p></Cartao>
        <Cartao><p className="text-xs text-texto-sec">A receber em aberto</p><p className="text-xl font-semibold tabular-nums">{fmtMoeda(soma(abertas.filter((l) => l.tipo === 'receita')))}</p></Cartao>
        <Cartao><p className="text-xs text-texto-sec">Margem bruta</p><p className="text-xl font-semibold tabular-nums">{fmtPct(dre.margemBruta)}</p></Cartao>
      </div>
    </div>
  );
}
function Alerta({ texto, acao, onClick }: { texto: string; acao: string; onClick: () => void }) {
  return (
    <div className="flex items-center gap-2 rounded-card border border-amber-300 bg-amber-50 p-3 text-sm">
      <AlertTriangle size={17} className="shrink-0 text-amber-600" /><span className="flex-1">{texto}</span>
      <button type="button" onClick={onClick} className="whitespace-nowrap font-medium text-primary hover:underline">{acao}</button>
    </div>
  );
}

// ---------------------------------------------------------------------
export function PainelDre({ lancs, cats, ano }: PropsPainel) {
  const [pct, setPct] = useState(false);
  const dre = useMemo(() => calcularDre(lancs, cats, ano), [lancs, cats, ano]);
  const exportar = () => baixar(`DRE-${ano}.csv`, listaMestraCsv(['Linha', ...MES, 'Total'], dre.linhas.map((l) => [l.nome, ...l.valores.map(n2), n2(l.total)])));
  return (
    <Cartao className="!p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-borda p-4">
        <div className="mr-auto"><h3 className="font-semibold">DRE gerencial {ano}</h3><p className="text-xs text-texto-sec">Regime de competência. Cancelados ficam fora. Investimentos, empréstimos e retiradas aparecem abaixo, fora do resultado.</p></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pct} onChange={(e) => setPct(e.target.checked)} />Margens em % da receita</label>
        <Botao variante="secundario" onClick={exportar}><Download size={15} className="mr-1 inline" />Exportar CSV</Botao>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-sm tabular-nums">
          <thead><tr className="bg-fundo text-xs text-texto-sec"><th className="sticky left-0 bg-fundo px-3 py-2 text-left">Linha</th>{MES.map((m) => <th key={m} className="px-2 py-2 text-right">{m}</th>)}<th className="px-3 py-2 text-right">Total</th></tr></thead>
          <tbody>
            {dre.linhas.map((l, i) => {
              const fora = l.tipo === 'info';
              const separador = fora && dre.linhas[i - 1]?.tipo !== 'info';
              return (
                <tr key={l.id} className={cx('border-t border-borda', l.tipo === 'subtotal' && 'bg-lavanda/50 font-semibold', l.tipo === 'resultado' && 'bg-lavanda font-bold text-marinho', fora && 'text-texto-sec', separador && 'border-t-4')}>
                  <td className="sticky left-0 whitespace-nowrap bg-inherit px-3 py-1.5">{l.nome}{l.id.startsWith('sem_cat') && <span className="ml-1 text-xs font-normal text-amber-700">(classifique)</span>}</td>
                  {l.valores.map((v, m) => <td key={m} className={cx('whitespace-nowrap px-2 py-1.5 text-right', cor(v))}>{pct && l.pct ? `${l.pct[m]}%` : v ? num.format(v) : '—'}</td>)}
                  <td className={cx('whitespace-nowrap px-3 py-1.5 text-right font-medium', cor(l.total))}>{fmtMoeda(l.total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-borda p-3 text-xs text-texto-sec">Lucro líquido do ano: <b className={cor(dre.lucroLiquido)}>{fmtMoeda(dre.lucroLiquido)}</b> · margem líquida {fmtPct(dre.margemLiquida)} · margem bruta {fmtPct(dre.margemBruta)}.</p>
    </Cartao>
  );
}

// ---------------------------------------------------------------------
export function PainelFluxo({ lancs, ano }: PropsPainel) {
  const f = useMemo(() => calcularFluxo(lancs, ano), [lancs, ano]);
  const dados = f.map((m) => ({ rotulo: MES[m.mes - 1], Entradas: m.entradas, Saídas: m.saidas }));
  const t = f.reduce((s, m) => ({ e: s.e + m.entradas, s: s.s + m.saidas, r: s.r + m.aReceber, p: s.p + m.aPagar }), { e: 0, s: 0, r: 0, p: 0 });
  const exportar = () => baixar(`Fluxo-de-caixa-${ano}.csv`, listaMestraCsv(['Mês', 'Entradas', 'Saídas', 'Saldo do mês', 'A receber', 'A pagar', 'Acumulado'],
    f.map((m) => [MES[m.mes - 1], n2(m.entradas), n2(m.saidas), n2(m.saldo), n2(m.aReceber), n2(m.aPagar), n2(m.acumulado)])));
  return (
    <div className="space-y-4">
      <Cartao>
        <div className="mb-2 flex flex-wrap items-baseline gap-2">
          <h3 className="mr-auto font-semibold">Fluxo de caixa {ano}</h3>
          <span className="text-xs text-texto-sec">Realizado pela data de pagamento; previsto pelo vencimento das contas em aberto.</span>
          <Botao variante="secundario" onClick={exportar}><Download size={15} className="mr-1 inline" />Exportar CSV</Botao>
        </div>
        <div className="h-60">
          <ResponsiveContainer>
            <BarChart data={dados} barGap={2} margin={{ top: 4, right: 0, left: -4, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#EEF0F3" />
              <XAxis dataKey="rotulo" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} width={60} tickFormatter={milhar} />
              <Tooltip formatter={(v: number) => fmtMoeda(v)} cursor={{ fill: '#EEF0FF' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} formatter={legenda} />
              <Bar dataKey="Entradas" fill={COR_RECEITA} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar dataKey="Saídas" fill={COR_DESPESA} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Cartao>
      <Cartao className="!p-0 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm tabular-nums">
          <thead><tr className="bg-fundo text-xs text-texto-sec">{['Mês', 'Entradas', 'Saídas', 'Saldo do mês', 'A receber (previsto)', 'A pagar (previsto)', 'Acumulado'].map((h, i) => <th key={h} className={cx('px-3 py-2', i ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
          <tbody>
            {f.map((m) => (
              <tr key={m.mes} className="border-t border-borda">
                <td className="px-3 py-1.5">{MES[m.mes - 1]}</td>
                <td className="px-3 py-1.5 text-right">{fmtMoeda(m.entradas)}</td><td className="px-3 py-1.5 text-right">{fmtMoeda(m.saidas)}</td>
                <td className={cx('px-3 py-1.5 text-right font-medium', cor(m.saldo))}>{fmtMoeda(m.saldo)}</td>
                <td className="px-3 py-1.5 text-right text-texto-sec">{fmtMoeda(m.aReceber)}</td><td className="px-3 py-1.5 text-right text-texto-sec">{fmtMoeda(m.aPagar)}</td>
                <td className={cx('px-3 py-1.5 text-right font-semibold', cor(m.acumulado))}>{fmtMoeda(m.acumulado)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-borda bg-lavanda/50 font-semibold">
              <td className="px-3 py-2">Total</td><td className="px-3 py-2 text-right">{fmtMoeda(t.e)}</td><td className="px-3 py-2 text-right">{fmtMoeda(t.s)}</td>
              <td className={cx('px-3 py-2 text-right', cor(t.e - t.s))}>{fmtMoeda(t.e - t.s)}</td><td className="px-3 py-2 text-right">{fmtMoeda(t.r)}</td><td className="px-3 py-2 text-right">{fmtMoeda(t.p)}</td><td />
            </tr>
          </tbody>
        </table>
        <p className="border-t border-borda p-3 text-xs text-texto-sec">O acumulado soma o saldo realizado com o previsto (a receber − a pagar), a partir de zero em janeiro. Não inclui o saldo bancário inicial.</p>
      </Cartao>
    </div>
  );
}

// ---------------------------------------------------------------------
type VistaContas = 'pagar' | 'pagas' | 'receber' | 'recebidas';
export function PainelContas({ lancs, cats, ano, editavel }: PropsPainel) {
  const { erro, feito } = useAviso();
  const hoje = hojeISO();
  const [vista, setVista] = useState<VistaContas>('pagar');
  const [busca, setBusca] = useState('');
  const nomeCat = (id: string | null) => cats.find((c) => c.id === id)?.nome ?? '—';
  const tipo = vista === 'pagar' || vista === 'pagas' ? 'despesa' : 'receita';
  const abertas = vista === 'pagar' || vista === 'receber';
  const lista = lancs
    .filter((l) => l.tipo === tipo && l.status === (abertas ? 'aberto' : 'pago') && (abertas || l.pagamento?.startsWith(String(ano))))
    .filter((l) => !busca || `${l.descricao} ${l.pessoa ?? ''} ${nomeCat(l.categoria_id)}`.toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => (abertas ? (a.vencimento ?? '9999').localeCompare(b.vencimento ?? '9999') : (b.pagamento ?? '').localeCompare(a.pagamento ?? '')));
  const faixas = abertas ? (['vencido', 'hoje', 'sete', 'trinta', 'depois', 'sem_data'] as Faixa[]).map((f) => {
    const xs = lista.filter((l) => faixaVencimento(l.vencimento, hoje) === f); return { f, qtd: xs.length, total: xs.reduce((s, l) => s + Number(l.valor), 0) };
  }) : [];
  const total = lista.reduce((s, l) => s + Number(l.valor), 0);
  const baixa = async (l: FinanceiroLancamento, pagar: boolean) => {
    try {
      await store.atualizar('financeiro_lancamentos', { id: l.id }, pagar ? { status: 'pago', pagamento: hoje, atualizado_em: new Date().toISOString() } : { status: 'aberto', pagamento: null, atualizado_em: new Date().toISOString() });
      feito(pagar ? 'Baixa registrada com a data de hoje.' : 'Baixa desfeita.');
    } catch (e) { erro(textoErro(e)); }
  };
  const abas: [VistaContas, string][] = [['pagar', 'A pagar'], ['pagas', `Pagas em ${ano}`], ['receber', 'A receber'], ['recebidas', `Recebidas em ${ano}`]];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-borda bg-white p-0.5">
          {abas.map(([id, r]) => <button key={id} type="button" onClick={() => setVista(id)} className={cx('rounded-md px-3 py-1.5 text-sm', vista === id ? 'bg-primary text-white' : 'hover:bg-fundo')}>{r}</button>)}
        </div>
        <div className="relative ml-auto"><Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" /><Entrada className="!w-64 pl-8" placeholder="Buscar descrição, pessoa, categoria" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
      </div>
      {abertas && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
          {faixas.map((x) => (
            <div key={x.f} className={cx('rounded-card border bg-white p-3', x.f === 'vencido' && x.qtd ? 'border-red-300 bg-red-50' : 'border-borda')}>
              <p className="text-xs text-texto-sec">{NOME_FAIXA[x.f]}</p><p className="font-semibold tabular-nums">{fmtMoeda(x.total)}</p><p className="text-xs text-texto-sec">{x.qtd} conta{x.qtd === 1 ? '' : 's'}</p>
            </div>
          ))}
        </div>
      )}
      <Cartao className="!p-0 overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead><tr className="bg-fundo text-xs text-texto-sec">
            <th className="px-3 py-2 text-left">{abertas ? 'Vencimento' : tipo === 'despesa' ? 'Pago em' : 'Recebido em'}</th><th className="px-3 py-2 text-left">Descrição</th>
            <th className="px-3 py-2 text-left">{tipo === 'despesa' ? 'Fornecedor' : 'Cliente'}</th><th className="px-3 py-2 text-left">Categoria</th><th className="px-3 py-2 text-right">Valor</th>{editavel && <th />}
          </tr></thead>
          <tbody>
            {lista.slice(0, 500).map((l) => {
              const vencida = abertas && l.vencimento && l.vencimento < hoje;
              return (
                <tr key={l.id} className="border-t border-borda">
                  <td className={cx('whitespace-nowrap px-3 py-1.5', vencida && 'font-medium text-red-700')}>{fmtData(abertas ? l.vencimento : l.pagamento)}{vencida && ' · vencida'}</td>
                  <td className="px-3 py-1.5">{l.descricao}</td><td className="px-3 py-1.5 text-texto-sec">{l.pessoa ?? '—'}</td>
                  <td className="px-3 py-1.5 text-texto-sec">{nomeCat(l.categoria_id)}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{fmtMoeda(Number(l.valor))}</td>
                  {editavel && <td className="px-3 py-1.5 text-right"><button type="button" className="whitespace-nowrap text-xs font-medium text-primary hover:underline" onClick={() => baixa(l, abertas)}>{abertas ? (tipo === 'despesa' ? 'Dar baixa (pago hoje)' : 'Recebido hoje') : 'Desfazer baixa'}</button></td>}
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-texto-sec">Nada por aqui.</td></tr>}
          </tbody>
          {lista.length > 0 && <tfoot><tr className="border-t-2 border-borda font-semibold"><td colSpan={4} className="px-3 py-2">{lista.length} conta{lista.length === 1 ? '' : 's'}{lista.length > 500 ? ' (mostrando 500)' : ''}</td><td className="px-3 py-2 text-right tabular-nums">{fmtMoeda(total)}</td>{editavel && <td />}</tr></tfoot>}
        </table>
      </Cartao>
    </div>
  );
}

// ---------------------------------------------------------------------
export function PainelClientes({ lancs, ano }: PropsPainel) {
  const [todos, setTodos] = useState(false);
  const r = useMemo(() => analisarClientes(lancs, hojeISO(), todos ? undefined : ano), [lancs, ano, todos]);
  const vencido = r.clientes.reduce((s, c) => s + c.vencido, 0);
  const porClasse = (k: 'A' | 'B' | 'C') => r.clientes.filter((c) => c.classe === k).length;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao><p className="text-2xl font-semibold tabular-nums">{r.clientes.length}</p><p className="text-xs text-texto-sec">Clientes com receita</p></Cartao>
        <Cartao><p className="text-2xl font-semibold tabular-nums">{fmtPct(r.concentracaoTop5)}</p><p className="text-xs text-texto-sec">Do faturamento nos 5 maiores {r.concentracaoTop5 > 50 && <span className="text-amber-700">· dependência alta</span>}</p></Cartao>
        <Cartao><p className={cx('text-2xl font-semibold tabular-nums', vencido > 0 && 'text-red-700')}>{fmtMoeda(vencido)}</p><p className="text-xs text-texto-sec">Vencido sem receber (inadimplência)</p></Cartao>
        <Cartao><p className="text-2xl font-semibold tabular-nums">{porClasse('A')} · {porClasse('B')} · {porClasse('C')}</p><p className="text-xs text-texto-sec">Curva ABC (A = 80% do faturamento)</p></Cartao>
      </div>
      <Cartao className="!p-0 overflow-x-auto">
        <div className="flex items-center gap-2 border-b border-borda p-3 text-sm">
          <span className="mr-auto text-texto-sec">Nomes de pessoas físicas ficam como código anônimo, a não ser que a importação tenha pedido para guardar o nome.</span>
          <label className="flex items-center gap-2"><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />Todos os anos</label>
        </div>
        <table className="w-full min-w-[820px] text-sm tabular-nums">
          <thead><tr className="bg-fundo text-xs text-texto-sec">{['Classe', 'Cliente', 'Faturamento', '% do total', 'Lançamentos', 'Ticket médio', 'Último', 'Em aberto', 'Vencido'].map((h, i) => <th key={h} className={cx('px-3 py-2', i > 1 ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
          <tbody>
            {r.clientes.slice(0, 300).map((c) => (
              <tr key={c.pessoa} className="border-t border-borda">
                <td className="px-3 py-1.5"><span className={cx('rounded px-1.5 py-0.5 text-xs font-semibold', c.classe === 'A' ? 'bg-green-100 text-green-800' : c.classe === 'B' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-texto-sec')}>{c.classe}</span></td>
                <td className="px-3 py-1.5">{c.pessoa}</td><td className="px-3 py-1.5 text-right">{fmtMoeda(c.total)}</td><td className="px-3 py-1.5 text-right">{fmtPct(c.participacao)}</td>
                <td className="px-3 py-1.5 text-right">{c.qtd}</td><td className="px-3 py-1.5 text-right">{fmtMoeda(c.ticket)}</td><td className="px-3 py-1.5 text-right">{fmtData(c.ultima)}</td>
                <td className="px-3 py-1.5 text-right">{c.aberto ? fmtMoeda(c.aberto) : '—'}</td><td className={cx('px-3 py-1.5 text-right', c.vencido > 0 && 'font-medium text-red-700')}>{c.vencido ? fmtMoeda(c.vencido) : '—'}</td>
              </tr>
            ))}
            {!r.clientes.length && <tr><td colSpan={9} className="px-3 py-6 text-center text-texto-sec">Sem receitas no período.</td></tr>}
          </tbody>
        </table>
      </Cartao>
    </div>
  );
}

