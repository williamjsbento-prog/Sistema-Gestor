import { describe, expect, it } from 'vitest';
import { despesasPorCategoria, filtrarNotas, lerValor, porDia, resumoMes, seisMeses, somarMes } from './meuEspaco';
import type { FinCategoria, FinLancamento, Nota } from '@/types/db';

const l = (p: Partial<FinLancamento>): FinLancamento => ({
  id: crypto.randomUUID(), usuario_id: 'u', tipo: 'despesa', descricao: 'x', valor: 10, data: '2026-12-05',
  categoria_id: null, pago: true, recorrente_mensal: false, origem_id: null, ...p,
});
const cat = (id: string, nome: string): FinCategoria => ({ id, usuario_id: 'u', nome, tipo: 'despesa', cor: '#7048E8', icone: 'circle' });

describe('somarMes', () => {
  it('vira o ano', () => { expect(somarMes('2026-12', 1)).toBe('2027-01'); expect(somarMes('2026-01', -1)).toBe('2025-12'); });
});

describe('lerValor', () => {
  it('entende formato brasileiro', () => {
    expect(lerValor('1.234,56')).toBe(1234.56);
    expect(lerValor('R$ 50')).toBe(50);
    expect(lerValor('12.5')).toBe(12.5);
    expect(lerValor('1.800')).toBe(1800);
    expect(lerValor('10.000')).toBe(10000);
    expect(lerValor('1.234.567')).toBe(1234567);
    expect(lerValor('')).toBeNull();
    expect(lerValor('abc')).toBeNull();
    expect(lerValor('-3')).toBeNull();
  });
});

describe('resumoMes', () => {
  it('soma só o mês e separa o que falta pagar', () => {
    const r = resumoMes([
      l({ tipo: 'receita', valor: 5000 }), l({ valor: 1200.1 }), l({ valor: 300, pago: false }),
      l({ valor: 999, data: '2026-11-30' }),
    ], '2026-12');
    expect(r).toEqual({ receitas: 5000, despesas: 1500.1, saldo: 3499.9, aPagar: 300 });
  });
});

describe('despesasPorCategoria', () => {
  it('ordena e junta o excedente em Outras', () => {
    const cats = ['a', 'b', 'c'].map((id) => cat(id, id.toUpperCase()));
    const f = despesasPorCategoria([
      l({ categoria_id: 'a', valor: 50 }), l({ categoria_id: 'b', valor: 300 }), l({ categoria_id: 'c', valor: 20 }),
      l({ valor: 5 }), l({ tipo: 'receita', valor: 9999 }),
    ], cats, '2026-12', 3);
    expect(f.map((x) => [x.nome, x.valor])).toEqual([['B', 300], ['A', 50], ['Outras', 25]]);
  });
});

describe('seisMeses e porDia', () => {
  it('seis meses terminando no atual', () => {
    const s = seisMeses([l({ valor: 40 })], '2026-12');
    expect(s.map((x) => x.rotulo)).toEqual(['Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']);
    expect(s[5]!.despesas).toBe(40);
  });
  it('agrupa por dia, mais recente primeiro', () => {
    const g = porDia([l({ data: '2026-12-01' }), l({ data: '2026-12-09' }), l({ data: '2026-12-09' })], '2026-12');
    expect(g.map(([d, ls]) => [d, ls.length])).toEqual([['2026-12-09', 2], ['2026-12-01', 1]]);
  });
});

describe('filtrarNotas', () => {
  const n = (p: Partial<Nota>): Nota => ({ id: crypto.randomUUID(), usuario_id: 'u', titulo: '', texto: '', cor: 'amarelo', fixada: false,
    checklist: [], etiqueta: null, iniciativa_id: null, atualizado_em: '2026-12-01T00:00:00Z', ...p });
  it('fixadas primeiro, busca no checklist, filtra etiqueta', () => {
    const notas = [n({ titulo: 'velha', atualizado_em: '2026-01-01' }), n({ titulo: 'nova', atualizado_em: '2026-12-20' }),
      n({ titulo: 'fixa', fixada: true }), n({ titulo: 'lista', checklist: [{ texto: 'Comprar café', feito: false }], etiqueta: 'casa' })];
    expect(filtrarNotas(notas, '', '').map((x) => x.titulo)).toEqual(['fixa', 'nova', 'lista', 'velha']);
    expect(filtrarNotas(notas, 'café', '').map((x) => x.titulo)).toEqual(['lista']);
    expect(filtrarNotas(notas, '', 'casa').length).toBe(1);
  });
});
