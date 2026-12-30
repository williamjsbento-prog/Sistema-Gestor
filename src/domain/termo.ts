import type { ImpactoRisco, NivelRisco3, ProjetoCusto, ProjetoEntrega, ProjetoItem, ProjetoRisco, Smart } from '@/types/db';

export const LETRAS_SMART: { chave: keyof Omit<Smart, 'kpi_id'>; letra: string; titulo: string; dica: string }[] = [
  { chave: 'especifico', letra: 'S', titulo: 'Específico', dica: 'O que exatamente vamos alcançar?' },
  { chave: 'mensuravel', letra: 'M', titulo: 'Mensurável', dica: 'Como vamos medir? De quanto para quanto?' },
  { chave: 'atingivel', letra: 'A', titulo: 'Atingível', dica: 'Por que é possível com os recursos que temos?' },
  { chave: 'relevante', letra: 'R', titulo: 'Relevante', dica: 'Por que isso importa para a empresa agora?' },
  { chave: 'temporal', letra: 'T', titulo: 'Temporal', dica: 'Até quando?' },
];
export const smartPreenchido = (s: Smart | null | undefined) =>
  LETRAS_SMART.filter((l) => (s?.[l.chave] ?? '').trim().length > 0).length;

export type NivelRisco = 'Baixo' | 'Médio' | 'Alto';
const PESO: Record<NivelRisco3 | ImpactoRisco, number> = { baixa: 1, baixo: 1, media: 2, medio: 2, alta: 3, alto: 3 };
/** Matriz 3×3: probabilidade × impacto. 1–2 baixo, 3–4 médio, 6–9 alto. */
export function nivelRisco(prob: NivelRisco3, imp: ImpactoRisco): NivelRisco {
  const p = PESO[prob] * PESO[imp];
  return p >= 6 ? 'Alto' : p >= 3 ? 'Médio' : 'Baixo';
}
export const COR_NIVEL: Record<NivelRisco, string> = { Baixo: '#12B886', Médio: '#F59F00', Alto: '#E03131' };

export const entregaAtrasada = (e: Pick<ProjetoEntrega, 'status' | 'data_prevista'>, hoje: string) =>
  e.status === 'prevista' && !!e.data_prevista && e.data_prevista < hoje;

export function resumoTermo(d: {
  entregas: ProjetoEntrega[]; riscos: ProjetoRisco[]; itens: ProjetoItem[]; custos: ProjetoCusto[];
  investimento: number | null | undefined; hoje: string;
}) {
  const realizado = d.custos.reduce((s, c) => s + Number(c.valor), 0);
  const prev = d.investimento ?? null;
  const abertos = d.riscos.filter((r) => r.status === 'aberto');
  return {
    entregues: d.entregas.filter((e) => e.status !== 'prevista').length,
    totalEntregas: d.entregas.length,
    entregasAtrasadas: d.entregas.filter((e) => entregaAtrasada(e, d.hoje)).length,
    riscosAltos: abertos.filter((r) => nivelRisco(r.probabilidade, r.impacto) === 'Alto'),
    riscosAbertos: abertos.length,
    premissasQuebradas: d.itens.filter((i) => i.tipo === 'premissa' && i.quebrada),
    realizado,
    pctCusto: prev && prev > 0 ? Math.round((realizado / prev) * 100) : null,
    estourou: prev != null && prev >= 0 && realizado > prev,
  };
}
