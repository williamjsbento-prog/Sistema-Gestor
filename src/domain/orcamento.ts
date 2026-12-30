import type { FinanceiroCategoria, FinanceiroLancamento, GrupoFinanceiro } from '@/types/db';
import { GRUPOS, calcularDre, dataDre, type LinhaDre } from './financas';

type L = Pick<FinanceiroLancamento, 'tipo' | 'valor' | 'competencia' | 'vencimento' | 'pagamento' | 'status' | 'categoria_id'>;
type Cat = Pick<FinanceiroCategoria, 'id' | 'grupo'>;
const r2 = (n: number) => Math.round(n * 100) / 100;
const zeros = () => Array(12).fill(0) as number[];

/** Natureza da conta no orçamento: receita (entra) ou despesa (sai). Grupos "ambos" contam como saída. */
export const naturezaDe = (g: GrupoFinanceiro): 'receita' | 'despesa' => (GRUPOS.find((x) => x.id === g)?.tipo === 'receita' ? 'receita' : 'despesa');
/** Transferências entre contas não se orçam. */
export const GRUPOS_ORCAVEIS = GRUPOS.filter((g) => g.id !== 'transferencias');

/** Realizado do ano por conta (competência), na natureza da conta: estornos abatem. */
export function realizadoPorConta(lancs: L[], cats: Cat[], ano: number): Map<string, number[]> {
  const nat = new Map(cats.map((c) => [c.id, naturezaDe(c.grupo)]));
  const r = new Map<string, number[]>();
  for (const l of lancs) {
    if (l.status === 'cancelado' || !l.categoria_id || !nat.has(l.categoria_id)) continue;
    const d = dataDre(l);
    if (!d || Number(d.slice(0, 4)) !== ano) continue;
    const sinal = l.tipo === nat.get(l.categoria_id) ? 1 : -1;
    const v = r.get(l.categoria_id) ?? zeros();
    v[Number(d.slice(5, 7)) - 1] += sinal * Number(l.valor);
    r.set(l.categoria_id, v);
  }
  for (const [k, v] of r) r.set(k, v.map(r2));
  return r;
}

/** Sugestão de orçamento: realizado de um ano-base corrigido por um percentual.
 *  "sazonal" mantém o desenho mês a mês; "media" divide o total igualmente (bom quando o ano-base está incompleto). */
export function sugerirOrcamento(lancs: L[], cats: Cat[], anoBase: number, pct: number, modo: 'sazonal' | 'media'): Map<string, number[]> {
  const f = 1 + pct / 100;
  const out = new Map<string, number[]>();
  for (const [id, v] of realizadoPorConta(lancs, cats, anoBase)) {
    const pos = v.map((x) => Math.max(0, x));
    if (!pos.some((x) => x > 0)) continue;
    if (modo === 'sazonal') out.set(id, pos.map((x) => Math.round(x * f)));
    else {
      const meses = pos.filter((x) => x > 0).length;
      const media = Math.round((pos.reduce((s, x) => s + x, 0) / meses) * f);
      out.set(id, Array(12).fill(media));
    }
  }
  return out;
}

/** Divide um total anual em 12 meses (centavos que sobram vão para dezembro). */
export function distribuirAnual(total: number): number[] {
  const base = Math.floor((total / 12) * 100) / 100;
  const v = Array(12).fill(base) as number[];
  v[11] = r2(total - base * 11);
  return v;
}

/** DRE do orçado: transforma os valores em "lançamentos" por competência e reaproveita a DRE de Finanças. */
export function dreOrcada(valores: { categoria_id: string; valores: number[] }[], cats: Cat[], ano: number) {
  const nat = new Map(cats.map((c) => [c.id, naturezaDe(c.grupo)]));
  const lancs: L[] = [];
  for (const v of valores) {
    const n = nat.get(v.categoria_id); if (!n) continue;
    v.valores.forEach((x, i) => {
      if (x) lancs.push({ tipo: n, valor: x, competencia: `${ano}-${String(i + 1).padStart(2, '0')}-01`, vencimento: null, pagamento: null, status: 'aberto', categoria_id: v.categoria_id });
    });
  }
  return calcularDre(lancs, cats, ano);
}

export interface Desvio {
  orcado: number; realizado: number; desvio: number; pct: number | null;
  /** true = bom para a empresa (receita acima ou despesa abaixo do orçado). */
  favoravel: boolean; alerta: boolean;
}
/** Desvio de um valor: "natureza" diz o que é bom. Alerta quando |%| passa do limite (ou há gasto sem orçamento). */
export function desvio(orcado: number, realizado: number, natureza: 'receita' | 'despesa', limitePct: number): Desvio {
  const d = r2(realizado - orcado);
  const pct = orcado ? Math.round((d / Math.abs(orcado)) * 1000) / 10 : null;
  const favoravel = natureza === 'receita' ? d >= 0 : d <= 0;
  const alerta = !favoravel && (pct == null ? Math.abs(d) > 0 : Math.abs(pct) > limitePct);
  return { orcado: r2(orcado), realizado: r2(realizado), desvio: d, pct, favoravel, alerta };
}

/** Último mês (1..12) com algum lançamento no ano; 0 se nenhum. Base do "acumulado até". */
export function ultimoMesRealizado(lancs: L[], ano: number) {
  let m = 0;
  for (const l of lancs) {
    const d = dataDre(l);
    if (l.status !== 'cancelado' && d && Number(d.slice(0, 4)) === ano) m = Math.max(m, Number(d.slice(5, 7)));
  }
  return m;
}
const soma = (v: number[], ate: number) => v.slice(0, ate).reduce((s, x) => s + x, 0);

export interface LinhaComparativo { id: string; nome: string; grupo: GrupoFinanceiro; natureza: 'receita' | 'despesa'; orcado: number[]; realizado: number[]; mes: Desvio; acumulado: Desvio; ano: Desvio }
/** Comparativo por conta: no mês escolhido, no acumulado até ele e no ano inteiro. */
export function compararContas(
  valores: { categoria_id: string; valores: number[] }[], cats: (Cat & { nome: string })[], lancs: L[], ano: number, mes: number, limitePct: number,
): LinhaComparativo[] {
  const real = realizadoPorConta(lancs, cats, ano);
  const orc = new Map(valores.map((v) => [v.categoria_id, v.valores]));
  return cats
    .filter((c) => c.grupo !== 'transferencias' && (orc.get(c.id)?.some((x) => x) || real.get(c.id)?.some((x) => x)))
    .map((c) => {
      const o = orc.get(c.id) ?? zeros(), r = real.get(c.id) ?? zeros(), n = naturezaDe(c.grupo);
      return {
        id: c.id, nome: c.nome, grupo: c.grupo, natureza: n, orcado: o, realizado: r,
        mes: desvio(o[mes - 1] ?? 0, r[mes - 1] ?? 0, n, limitePct),
        acumulado: desvio(soma(o, mes), soma(r, mes), n, limitePct),
        ano: desvio(soma(o, 12), soma(r, 12), n, limitePct),
      };
    });
}

/** Linhas da DRE (orçado × realizado) no acumulado até o mês. Subtotais e resultado: positivo = lucro. */
export function compararDre(orc: LinhaDre[], real: LinhaDre[], mes: number, limitePct: number) {
  return orc.map((o) => {
    const r = real.find((x) => x.id === o.id);
    // na DRE as despesas já vêm negativas: "maior" é sempre melhor
    return { linha: o, real: r, acumulado: desvio(soma(o.valores, mes), soma(r?.valores ?? zeros(), mes), 'receita', limitePct) };
  });
}

/** Distorções: contas fora do limite no acumulado, das maiores em R$ para as menores. */
export const distorcoes = (linhas: LinhaComparativo[]) =>
  linhas.filter((l) => l.acumulado.alerta).sort((a, b) => Math.abs(b.acumulado.desvio) - Math.abs(a.acumulado.desvio));
