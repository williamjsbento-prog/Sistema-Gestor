/** Formatação pt-BR: datas dd/mm/aaaa e moeda R$ 1.234,56. */
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export const fmtMoeda = (v: number | null | undefined) => (v == null ? '—' : moeda.format(v));
export const fmtNumero = (v: number | null | undefined) => (v == null ? '—' : numero.format(v));
export const fmtPct = (v: number | null | undefined) => (v == null ? '—' : `${numero.format(v)}%`);

export function fmtData(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

export function fmtDataLonga(d = new Date()): string {
  const t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1); // "Terça-feira, 8 de dezembro de 2026"
}

export const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const MESES_LONGOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** Valor do KPI conforme a unidade (resultado de % guardado como fração 0–1 vira 0–100). */
export function fmtKpi(v: number | null | undefined, unidade: string): string {
  if (v == null) return '—';
  if (unidade === '%') return fmtPct(v);
  if (unidade === 'R$') return fmtMoeda(v);
  if (unidade === 'dias') return `${numero.format(v)} dias`;
  return numero.format(v);
}

export const iniciais = (nome: string) =>
  nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
