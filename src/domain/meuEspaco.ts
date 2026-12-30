import type { FinCategoria, FinLancamento, Nota } from '@/types/db';
import { MESES } from '@/lib/format';

/** "2026-12" → "2027-01" (delta = +1) ou "2026-11" (delta = -1). */
export function somarMes(mes: string, delta: number): string {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a!, m! - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Aceita "1.234,56", "1234,56", "1234.56" ou "R$ 50". Devolve null se não for um valor válido. */
export function lerValor(txt: string): number | null {
  let t = txt.replace(/[R$\s]/g, '');
  if (!t) return null;
  // Vírgula = decimal brasileiro. Sem vírgula, "1.800" ou "10.000" são milhares; "12.5" é decimal.
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

const doMes = (l: FinLancamento, mes: string) => l.data.slice(0, 7) === mes;

export function resumoMes(lancs: FinLancamento[], mes: string) {
  let receitas = 0, despesas = 0, aPagar = 0;
  for (const l of lancs) {
    if (!doMes(l, mes)) continue;
    const v = Number(l.valor);
    if (l.tipo === 'receita') receitas += v;
    else { despesas += v; if (!l.pago) aPagar += v; }
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { receitas: r(receitas), despesas: r(despesas), saldo: r(receitas - despesas), aPagar: r(aPagar) };
}

export interface FatiaCategoria { id: string; nome: string; cor: string; valor: number }

/** Despesas do mês por categoria, maiores primeiro; além de `max`, o resto vira "Outras". */
export function despesasPorCategoria(lancs: FinLancamento[], cats: FinCategoria[], mes: string, max = 6): FatiaCategoria[] {
  const soma = new Map<string, number>();
  for (const l of lancs) {
    if (l.tipo !== 'despesa' || !doMes(l, mes)) continue;
    const k = l.categoria_id ?? '';
    soma.set(k, (soma.get(k) ?? 0) + Number(l.valor));
  }
  const fatias = [...soma].map(([id, valor]) => {
    const c = cats.find((x) => x.id === id);
    return { id: id || 'sem', nome: c?.nome ?? 'Sem categoria', cor: c?.cor ?? '#ADB5BD', valor: Math.round(valor * 100) / 100 };
  }).sort((a, b) => b.valor - a.valor);
  if (fatias.length <= max) return fatias;
  const resto = fatias.slice(max - 1).reduce((s, f) => s + f.valor, 0);
  return [...fatias.slice(0, max - 1), { id: 'outras', nome: 'Outras', cor: '#868E96', valor: Math.round(resto * 100) / 100 }];
}

/** Receitas e despesas dos 6 meses que terminam em `mes`. */
export function seisMeses(lancs: FinLancamento[], mes: string) {
  return Array.from({ length: 6 }, (_, i) => {
    const m = somarMes(mes, i - 5);
    const { receitas, despesas } = resumoMes(lancs, m);
    return { mes: m, rotulo: MESES[Number(m.slice(5)) - 1]!, receitas, despesas };
  });
}

/** Lançamentos do mês agrupados por dia, do mais recente ao mais antigo. */
export function porDia(lancs: FinLancamento[], mes: string): [string, FinLancamento[]][] {
  const g = new Map<string, FinLancamento[]>();
  for (const l of lancs.filter((x) => doMes(x, mes)).sort((a, b) => b.data.localeCompare(a.data))) {
    const d = l.data.slice(0, 10);
    g.set(d, [...(g.get(d) ?? []), l]);
  }
  return [...g];
}

/** Fixadas primeiro, depois as editadas mais recentemente. Busca no título, texto e checklist. */
export function filtrarNotas(notas: Nota[], busca: string, etiqueta: string): Nota[] {
  const b = busca.trim().toLowerCase();
  return notas
    .filter((n) => !etiqueta || n.etiqueta === etiqueta)
    .filter((n) => !b || [n.titulo, n.texto, ...n.checklist.map((c) => c.texto)].some((t) => t.toLowerCase().includes(b)))
    .sort((a, c) => Number(c.fixada) - Number(a.fixada) || c.atualizado_em.localeCompare(a.atualizado_em));
}
