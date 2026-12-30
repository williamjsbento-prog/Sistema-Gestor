import { describe, expect, it } from 'vitest';
import { entregaAtrasada, nivelRisco, resumoTermo, smartPreenchido } from './termo';
import type { ProjetoCusto, ProjetoEntrega, ProjetoItem, ProjetoRisco } from '@/types/db';

const base = { id: 'x', empresa_id: 'e', iniciativa_id: 'p' };
const ent = (p: Partial<ProjetoEntrega>): ProjetoEntrega => ({ ...base, nome: 'E', data_prevista: null, data_entrega: null, responsavel_id: null, status: 'prevista', evidencia: null, ordem: 0, ...p });
const ris = (p: Partial<ProjetoRisco>): ProjetoRisco => ({ ...base, descricao: 'R', probabilidade: 'media', impacto: 'medio', resposta: 'mitigar', acao: null, responsavel_id: null, status: 'aberto', ...p });

describe('termo de abertura', () => {
  it('nível do risco na matriz 3×3', () => {
    expect(nivelRisco('baixa', 'baixo')).toBe('Baixo');
    expect(nivelRisco('baixa', 'medio')).toBe('Baixo');
    expect(nivelRisco('media', 'medio')).toBe('Médio');
    expect(nivelRisco('alta', 'baixo')).toBe('Médio');
    expect(nivelRisco('alta', 'medio')).toBe('Alto');
    expect(nivelRisco('alta', 'alto')).toBe('Alto');
  });
  it('SMART conta só letras preenchidas', () => {
    expect(smartPreenchido(null)).toBe(0);
    expect(smartPreenchido({ especifico: 'x', mensuravel: '  ', temporal: 'dez' })).toBe(2);
  });
  it('entrega atrasada só quando prevista e com data passada', () => {
    expect(entregaAtrasada({ status: 'prevista', data_prevista: '2026-01-01' }, '2026-02-01')).toBe(true);
    expect(entregaAtrasada({ status: 'entregue', data_prevista: '2026-01-01' }, '2026-02-01')).toBe(false);
    expect(entregaAtrasada({ status: 'prevista', data_prevista: null }, '2026-02-01')).toBe(false);
  });
  it('resumo: entregas, riscos altos abertos, premissas quebradas e custo', () => {
    const itens: ProjetoItem[] = [{ ...base, tipo: 'premissa', texto: 'P', quebrada: true, ordem: 0 }, { ...base, tipo: 'restricao', texto: 'R', quebrada: true, ordem: 1 }];
    const custos = [{ valor: 3000 }, { valor: 2200 }] as ProjetoCusto[];
    const r = resumoTermo({
      entregas: [ent({ status: 'entregue' }), ent({ data_prevista: '2026-01-01' }), ent({})],
      riscos: [ris({ probabilidade: 'alta', impacto: 'alto' }), ris({ probabilidade: 'alta', impacto: 'alto', status: 'fechado' }), ris({})],
      itens, custos, investimento: 8000, hoje: '2026-06-01',
    });
    expect([r.entregues, r.totalEntregas, r.entregasAtrasadas]).toEqual([1, 3, 1]);
    expect(r.riscosAltos).toHaveLength(1); expect(r.riscosAbertos).toBe(2);
    expect(r.premissasQuebradas).toHaveLength(1);
    expect([r.realizado, r.pctCusto, r.estourou]).toEqual([5200, 65, false]);
    expect(resumoTermo({ entregas: [], riscos: [], itens: [], custos, investimento: 5000, hoje: '2026-06-01' }).estourou).toBe(true);
    expect(resumoTermo({ entregas: [], riscos: [], itens: [], custos, investimento: null, hoje: '2026-06-01' }).pctCusto).toBeNull();
  });
});
