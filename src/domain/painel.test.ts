import { describe, expect, it } from 'vitest';
import { entregasPorMes, saudacao, ultimosMeses } from './painel';
import type { Acao } from '@/types/db';

const a = (p: Partial<Acao>) => ({ status: 'Em Andamento', pct_conclusao: 0, inicio: null, fim: null, conclusao: null, ...p }) as Acao;

describe('painel', () => {
  it('últimos meses atravessando o ano', () => expect(ultimosMeses('2027-02-10', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']));
  it('concluídas e atrasadas por mês', () => {
    const r = entregasPorMes([
      a({ status: 'Concluído', pct_conclusao: 100, conclusao: '2027-01-05', fim: '2027-01-10' }),
      a({ status: 'Concluído', pct_conclusao: 100, conclusao: '2027-02-03', fim: '2027-01-20' }), // entregue com atraso
      a({ fim: '2027-01-25' }),                                                                     // aberta e vencida
      a({ fim: '2027-02-28' }),                                                                     // ainda no prazo
      a({ status: 'Cancelado', fim: '2027-01-02' }),
    ], '2027-02-10', 2);
    expect(r).toEqual([{ mes: '2027-01', concluidas: 1, atrasadas: 2 }, { mes: '2027-02', concluidas: 1, atrasadas: 0 }]);
  });
  it('saudação', () => { expect(saudacao(8)).toBe('Bom dia'); expect(saudacao(14)).toBe('Boa tarde'); expect(saudacao(20)).toBe('Boa noite'); });
});
