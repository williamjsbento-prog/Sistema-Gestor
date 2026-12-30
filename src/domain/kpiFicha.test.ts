import { describe, expect, it } from 'vitest';
import { anosDisponiveis, gradeAno, lerNumero, numeroCampo, resumoAno, situacaoDoFarol } from './kpiFicha';
import type { KpiLancamento } from '@/types/db';

const k = { unidade: '%' as const, referencia: 'Maior Melhor' as const, tolerancia_amarelo: 10 };
const l = (p: Partial<KpiLancamento>): KpiLancamento => ({ id: crypto.randomUUID(), empresa_id: 'e', kpi_id: 'k', ano: 2026, mes: 1,
  numerador: null, denominador: null, resultado_direto: null, meta: null, ...p });

describe('lerNumero', () => {
  it('formato brasileiro, negativos e vazio', () => {
    expect(lerNumero('12,5')).toBe(12.5);
    expect(lerNumero('1.234,56')).toBe(1234.56);
    expect(lerNumero('1.800')).toBe(1800);
    expect(lerNumero('-3')).toBe(-3);
    expect(lerNumero('95%')).toBe(95);
    expect(lerNumero('')).toBeNull();
    expect(lerNumero('abc')).toBeUndefined();
  });
  it('numeroCampo volta para vírgula', () => { expect(numeroCampo(12.5)).toBe('12,5'); expect(numeroCampo(null)).toBe(''); });
});

describe('gradeAno e resumoAno', () => {
  const lancs = [
    l({ mes: 1, numerador: 90, denominador: 100, meta: 85 }), // 90% verde
    l({ mes: 2, resultado_direto: 80, meta: 85 }),             // amarelo (dentro de 10%)
    l({ mes: 3, resultado_direto: 50, meta: 85 }),             // vermelho
    l({ mes: 4, meta: 85 }),                                   // só meta
    l({ ano: 2025, mes: 1, resultado_direto: 1 }),
  ];
  const g = gradeAno(k, lancs, 2026);
  it('12 meses com farol', () => {
    expect(g).toHaveLength(12);
    expect(g.slice(0, 4).map((x) => x.farol)).toEqual(['verde', 'amarelo', 'vermelho', 'cinza']);
    expect(g[0]!.resultado).toBeCloseTo(90);
    expect(g[11]!.lanc).toBeNull();
  });
  it('média, mediana e meses na meta', () => {
    const r = resumoAno(g);
    expect(r.lancados).toBe(3); expect(r.naMeta).toBe(1);
    expect(r.media).toBeCloseTo(73.33, 1); expect(r.mediana).toBeCloseTo(80);
  });
  it('situação sugerida', () => {
    expect(situacaoDoFarol('verde')).toBe('Dentro do Esperado');
    expect(situacaoDoFarol('vermelho')).toBe('Fora do Esperado');
    expect(situacaoDoFarol('cinza')).toBeNull();
  });
  it('anos do seletor', () => { expect(anosDisponiveis([{ ano: 2020 }], 2026)).toEqual([2027, 2026, 2025, 2024, 2020]); });
});
