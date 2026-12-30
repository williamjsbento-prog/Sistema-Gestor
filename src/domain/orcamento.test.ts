import { describe, expect, it } from 'vitest';
import { compararContas, compararDre, desvio, distorcoes, distribuirAnual, dreOrcada, realizadoPorConta, sugerirOrcamento, ultimoMesRealizado } from './orcamento';
import { calcularDre } from './financas';

const cats = [
  { id: 'rec', nome: 'Venda de serviços', grupo: 'receita_bruta' as const },
  { id: 'alu', nome: 'Aluguel', grupo: 'administrativas' as const },
  { id: 'tr', nome: 'Transferência', grupo: 'transferencias' as const },
];
const L = (o: object) => ({ tipo: 'receita', valor: 0, competencia: null, vencimento: null, pagamento: null, status: 'pago', categoria_id: null, ...o }) as never;
const lancs = [
  L({ valor: 1000, competencia: '2026-01-10', categoria_id: 'rec' }),
  L({ valor: 1200, competencia: '2026-02-10', categoria_id: 'rec' }),
  L({ tipo: 'despesa', valor: 100, competencia: '2026-02-11', categoria_id: 'rec' }), // estorno abate a receita
  L({ tipo: 'despesa', valor: 500, competencia: '2026-01-05', categoria_id: 'alu' }),
  L({ tipo: 'despesa', valor: 650, competencia: '2026-02-05', categoria_id: 'alu' }),
  L({ tipo: 'despesa', valor: 999, competencia: '2026-03-05', categoria_id: 'alu', status: 'cancelado' }),
];

describe('Orçamento', () => {
  it('realizado por conta na natureza da conta, sem cancelados', () => {
    const r = realizadoPorConta(lancs, cats, 2026);
    expect(r.get('rec')!.slice(0, 3)).toEqual([1000, 1100, 0]);
    expect(r.get('alu')!.slice(0, 3)).toEqual([500, 650, 0]);
    expect(ultimoMesRealizado(lancs, 2026)).toBe(2);
  });
  it('sugere o próximo ano pelo realizado + %, sazonal ou pela média', () => {
    expect(sugerirOrcamento(lancs, cats, 2026, 10, 'sazonal').get('rec')!.slice(0, 3)).toEqual([1100, 1210, 0]);
    expect(sugerirOrcamento(lancs, cats, 2026, 10, 'media').get('alu')).toEqual(Array(12).fill(633));
  });
  it('distribui o total anual sem perder centavos', () => {
    const v = distribuirAnual(1000);
    expect(v[0]).toBe(83.33); expect(v.reduce((s, x) => s + x, 0)).toBeCloseTo(1000, 2);
  });
  it('desvio: receita abaixo e despesa acima são desfavoráveis; alerta só acima do limite', () => {
    expect(desvio(1000, 950, 'receita', 10)).toMatchObject({ desvio: -50, pct: -5, favoravel: false, alerta: false });
    expect(desvio(1000, 1200, 'despesa', 10)).toMatchObject({ desvio: 200, pct: 20, favoravel: false, alerta: true });
    expect(desvio(1000, 700, 'despesa', 10)).toMatchObject({ favoravel: true, alerta: false });
    expect(desvio(0, 300, 'despesa', 10)).toMatchObject({ pct: null, alerta: true }); // gasto sem orçamento
  });
  it('compara por conta (mês, acumulado e ano) e lista as distorções', () => {
    const valores = [{ categoria_id: 'rec', valores: Array(12).fill(1000) }, { categoria_id: 'alu', valores: Array(12).fill(500) }];
    const c = compararContas(valores, cats, lancs, 2026, 2, 10);
    const alu = c.find((x) => x.id === 'alu')!;
    expect(alu.mes).toMatchObject({ orcado: 500, realizado: 650, pct: 30, alerta: true });
    expect(alu.acumulado).toMatchObject({ orcado: 1000, realizado: 1150, pct: 15 });
    expect(c.find((x) => x.id === 'rec')!.acumulado).toMatchObject({ orcado: 2000, realizado: 2100, favoravel: true });
    expect(distorcoes(c).map((x) => x.id)).toEqual(['alu']);
  });
  it('DRE orçada com a mesma estrutura da DRE realizada', () => {
    const valores = [{ categoria_id: 'rec', valores: Array(12).fill(1000) }, { categoria_id: 'alu', valores: Array(12).fill(500) }];
    const o = dreOrcada(valores, cats, 2026);
    expect(o.lucroLiquido).toBe(6000);
    const d = compararDre(o.linhas, calcularDre(lancs, cats, 2026).linhas, 2, 10);
    const liq = d.find((x) => x.linha.id === 'liquido')!;
    expect(liq.acumulado).toMatchObject({ orcado: 1000, realizado: 950, pct: -5, favoravel: false, alerta: false });
  });
});
