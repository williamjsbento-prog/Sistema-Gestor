import { describe, expect, it } from 'vitest';
import { AREAS_RAIOX, TOTAL_PERGUNTAS, leituraPct, resultadoArea, resumoRaioX, swotSugerida } from './raioX';

describe('Raio-X da Gestão (8 perguntas)', () => {
  it('tem 7 áreas, 8 perguntas e códigos únicos', () => {
    expect(AREAS_RAIOX).toHaveLength(7);
    expect(TOTAL_PERGUNTAS).toBe(8);
    const cods = AREAS_RAIOX.flatMap((a) => a.perguntas.map((p) => p.codigo));
    expect(cods).toEqual(['E1', 'F1', 'F2', 'C1', 'A1', 'P1', 'G1', 'T1']);
    AREAS_RAIOX.forEach((a) => a.perguntas.forEach((p) => { expect(p.codigo[0]).toBe(a.codigo); expect(p.observar.length).toBeGreaterThan(2); }));
  });
  it('percentual da área = média × 20, ignora perguntas antigas, e faixas de leitura', () => {
    expect(resultadoArea('F', [{ pergunta: 'F1', nota: 2 }, { pergunta: 'F2', nota: 1 }, { pergunta: 'F5', nota: 5 }, { pergunta: 'E1', nota: 5 }])).toEqual({ media: 1.5, pct: 30, respondidas: 2 });
    expect(resultadoArea('G', [])).toBeNull();
    expect([20, 36, 68, 80, 95].map(leituraPct)).toEqual(['Não existe', 'Começando', 'Organizado', 'Controlado', 'Referência']);
  });
  it('prioridades pesam a dor do cliente; fortes são as notas 4 e 5', () => {
    const r = resumoRaioX([
      { pergunta: 'F2', nota: 2 }, { pergunta: 'E1', nota: 1 }, { pergunta: 'C1', nota: 5 }, { pergunta: 'A1', nota: 4 }, { pergunta: 'P1', nota: 3 },
    ], { F: 3 });
    expect(r.prioridades.map((p) => p.codigo)).toEqual(['F2', 'E1', 'P1', 'A1']);
    expect(r.prioridades[0].prioridade).toBe(9);
    expect(r.fortes.map((p) => p.codigo)).toEqual(['C1', 'A1']);
    expect(r.geral).toBe(Math.round((40 + 20 + 100 + 80 + 60) / 5));
  });
  it('sugere forças e fraquezas da SWOT a partir das notas', () => {
    const s = swotSugerida([{ pergunta: 'C1', nota: 5 }, { pergunta: 'F1', nota: 1 }, { pergunta: 'P1', nota: 3 }]);
    expect(s.forcas).toContain('Comercial e Marketing');
    expect(s.fraquezas).toContain('Finanças');
    expect(s.fraquezas).not.toContain('Processos');
  });
});
