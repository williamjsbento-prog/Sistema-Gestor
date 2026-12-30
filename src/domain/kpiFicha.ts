import { farolValor, media, mediana, resultadoKpi, type Farol } from './calc';
import type { Kpi, KpiLancamento } from '@/types/db';

/** Lê número digitado em pt-BR ("12,5", "1.234,56", "-3"). Vazio → null; inválido → undefined. */
export function lerNumero(txt: string): number | null | undefined {
  let t = txt.trim().replace(/\s|R\$|%/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** Número para mostrar num campo editável ("12,5"); null vira vazio. */
export const numeroCampo = (n: number | null | undefined) =>
  n == null ? '' : String(Math.round(n * 10000) / 10000).replace('.', ',');

export interface LinhaMes { mes: number; lanc: KpiLancamento | null; resultado: number | null; meta: number | null; farol: Farol }

/** Os 12 meses do ano, com o lançamento (se houver), o resultado calculado e o farol. */
export function gradeAno(kpi: Pick<Kpi, 'unidade' | 'referencia' | 'tolerancia_amarelo'>, lancs: KpiLancamento[], ano: number): LinhaMes[] {
  return Array.from({ length: 12 }, (_, i) => {
    const lanc = lancs.find((l) => l.ano === ano && l.mes === i + 1) ?? null;
    const resultado = lanc ? resultadoKpi(lanc, kpi.unidade) : null;
    const meta = lanc?.meta ?? null;
    return { mes: i + 1, lanc, resultado, meta, farol: farolValor(resultado, meta, kpi) };
  });
}

export function resumoAno(linhas: LinhaMes[]) {
  const comResultado = linhas.filter((l) => l.resultado != null);
  return {
    media: media(linhas.map((l) => l.resultado)),
    mediana: mediana(linhas.map((l) => l.resultado)),
    lancados: comResultado.length,
    naMeta: comResultado.filter((l) => l.farol === 'verde').length,
  };
}

/** Situação sugerida para a análise crítica a partir do farol do mês. */
export const situacaoDoFarol = (f: Farol) => (f === 'verde' ? 'Dentro do Esperado' : f === 'cinza' ? null : 'Fora do Esperado');

/** Anos para o seletor: de 2 anos atrás até o próximo, mais qualquer ano já lançado. */
export function anosDisponiveis(lancs: Pick<KpiLancamento, 'ano'>[], atual: number): number[] {
  return [...new Set([atual - 2, atual - 1, atual, atual + 1, ...lancs.map((l) => l.ano)])].sort((a, b) => b - a);
}
