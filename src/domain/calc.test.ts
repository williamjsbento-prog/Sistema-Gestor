import { describe, expect, it } from 'vitest';
import * as c from './calc';
import type { AcaoStatus, KpiLancamento } from '@/types/db';

const HOJE = '2026-06-15';
const acao = (status: AcaoStatus, pct: number, fim: string | null, inicio: string | null = '2026-01-01') =>
  ({ status, pct_conclusao: pct, fim, inicio });

describe('ações', () => {
  it('status de prazo da ação', () => {
    expect(c.statusPrazoAcao(acao('Cancelado', 0, '2026-01-01'), HOJE)).toBe('Cancelada');
    expect(c.statusPrazoAcao(acao('Em Andamento', 100, '2026-01-01'), HOJE)).toBe('Dentro Previsto');
    expect(c.statusPrazoAcao(acao('Em Andamento', 50, HOJE), HOJE)).toBe('Dentro Previsto');
    expect(c.statusPrazoAcao(acao('Em Andamento', 50, '2026-06-14'), HOJE)).toBe('Fora Previsto');
    expect(c.statusPrazoAcao(acao('Não Iniciado', 0, null), HOJE)).toBe('Fora Previsto');
  });
  it('dias de atraso', () => {
    expect(c.diasAtraso(acao('Em Andamento', 10, '2026-06-05'), HOJE)).toBe(10);
    expect(c.diasAtraso(acao('Em Andamento', 10, '2026-06-20'), HOJE)).toBe(0);
  });
});

describe('iniciativas', () => {
  const acoes = [
    acao('Concluído', 100, '2026-03-01', '2026-02-01'),
    acao('Em Andamento', 50, '2026-05-01', '2026-01-10'),  // fora do previsto
    acao('Em Andamento', 0, '2026-09-30', '2026-04-01'),
    acao('Cancelado', 0, '2027-12-31', '2025-01-01'),       // ignorada nos %
  ];
  it('% conclusão usa só ações válidas', () => expect(c.pctConclusao(acoes)).toBe(50));
  it('% conclusão sem ações é 0', () => expect(c.pctConclusao([])).toBe(0));
  it('% atraso', () => expect(c.pctAtraso(acoes, HOJE)).toBe(33));
  it('status', () => {
    expect(c.statusIniciativa({ status_manual: null }, acoes)).toBe('Em Aberto');
    expect(c.statusIniciativa({ status_manual: null }, [acao('Concluído', 100, null)])).toBe('Finalizado');
    expect(c.statusIniciativa({ status_manual: 'rascunho' }, acoes)).toBe('Rascunho');
  });
  it('início, término e duração consideram as ações da iniciativa', () => {
    expect(c.inicioIniciativa(acoes)).toBe('2025-01-01');
    expect(c.terminoIniciativa(acoes)).toBe('2027-12-31');
    expect(c.duracaoDias([acao('Em Andamento', 0, '2026-01-31', '2026-01-01')])).toBe(30);
  });
  it('status de prazo', () => {
    expect(c.statusPrazoIniciativa([acao('Concluído', 100, '2020-01-01')], HOJE)).toBe('Finalizado');
    expect(c.statusPrazoIniciativa([acao('Em Andamento', 10, '2026-12-01')], HOJE)).toBe('Em Dia');
    expect(c.statusPrazoIniciativa([acao('Em Andamento', 10, '2026-01-01')], HOJE)).toBe('Atrasado');
  });
  it('resumo', () => {
    const r = c.resumoIniciativa({ status_manual: null }, acoes, HOJE);
    expect(r).toMatchObject({ nAcoes: 3, atrasadas: 1, concluidas: 1, emAberto: 2 });
  });
});

describe('matriz', () => {
  it('quadrantes', () => {
    expect(c.quadrante('Alto', 'Baixo')).toBe('Rápido Ganho');
    expect(c.quadrante('Alto', 'Alto')).toBe('Alta Prioridade');
    expect(c.quadrante('Baixo', 'Baixo')).toBe('Baixa Prioridade');
    expect(c.quadrante('Baixo', 'Alto')).toBe('On Hold');
  });
  it('notas ponderadas: Alto quando ≥ 3', () => {
    const notas = { estrategia: 5, cliente: 4, financeiro: 3, risco: 2, custo: 2, prazo: 2, pessoas: 3, complexidade: 2 };
    const r = c.quadrantePorNotas(notas);
    expect(r.impacto).toBe(3.5);
    expect(r.esforco).toBe(2.25);
    expect(r.quadrante).toBe('Rápido Ganho');
    const pesado = c.quadrantePorNotas(notas, { ...c.PESOS_PADRAO, risco: 10 });
    expect(pesado.nivelImpacto).toBe('Baixo');
  });
});

describe('KPIs', () => {
  const kMaior = { referencia: 'Maior Melhor' as const, tolerancia_amarelo: 10, unidade: 'número' as const };
  const kMenor = { referencia: 'Menor Melhor' as const, tolerancia_amarelo: 10 };
  it('resultado', () => {
    expect(c.resultadoKpi({ numerador: 5, denominador: 100, resultado_direto: null })).toBe(0.05);
    expect(c.resultadoKpi({ numerador: 5, denominador: 100, resultado_direto: null }, '%')).toBe(5);
    expect(c.resultadoKpi({ numerador: 5, denominador: 0, resultado_direto: null })).toBeNull();
    expect(c.resultadoKpi({ numerador: 5, denominador: null, resultado_direto: null })).toBeNull();
    expect(c.resultadoKpi({ numerador: 5, denominador: 10, resultado_direto: 72 })).toBe(72);
  });
  it('farol Maior Melhor', () => {
    expect(c.farolValor(70, 70, kMaior)).toBe('verde');
    expect(c.farolValor(64, 70, kMaior)).toBe('amarelo'); // tolerância = 7
    expect(c.farolValor(62, 70, kMaior)).toBe('vermelho');
    expect(c.farolValor(null, 70, kMaior)).toBe('cinza');
  });
  it('farol Menor Melhor', () => {
    expect(c.farolValor(4, 5, kMenor)).toBe('verde');
    expect(c.farolValor(5.4, 5, kMenor)).toBe('amarelo');
    expect(c.farolValor(6, 5, kMenor)).toBe('vermelho');
  });
  it('farol do KPI usa o último mês lançado', () => {
    const l = (mes: number, r: number | null): KpiLancamento => ({
      id: String(mes), empresa_id: '', kpi_id: '', ano: 2026, mes,
      numerador: null, denominador: null, resultado_direto: r, meta: 70,
    });
    expect(c.farolKpi(kMaior, [l(1, 50), l(3, 80), l(4, null)])).toBe('verde');
    expect(c.farolKpi(kMaior, [])).toBe('cinza');
  });
  it('farol do objetivo = pior', () => {
    expect(c.farolObjetivo(['verde', 'amarelo', 'vermelho'])).toBe('vermelho');
    expect(c.farolObjetivo(['verde', 'cinza'])).toBe('verde');
    expect(c.farolObjetivo([])).toBe('cinza');
  });
  it('média e mediana', () => {
    expect(c.media([1, 2, null, 6])).toBe(3);
    expect(c.mediana([5, 1, 3, null])).toBe(3);
    expect(c.mediana([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('finanças e carreira', () => {
  it('saldo do mês', () => {
    const r = c.resumoFinancasMes([
      { tipo: 'receita', valor: 5000, data: '2026-06-05' },
      { tipo: 'despesa', valor: 1200.5, data: '2026-06-10' },
      { tipo: 'despesa', valor: 999, data: '2026-07-01' },
    ], 2026, 6);
    expect(r).toEqual({ receitas: 5000, despesas: 1200.5, saldo: 3799.5 });
  });
  it('3 maiores lacunas', () => {
    const cs = [
      { nome: 'A', nivel_atual: 1, nivel_desejado: 5 },
      { nome: 'B', nivel_atual: 3, nivel_desejado: 4 },
      { nome: 'C', nivel_atual: 2, nivel_desejado: 5 },
      { nome: 'D', nivel_atual: 5, nivel_desejado: 5 },
      { nome: 'E', nivel_atual: 2, nivel_desejado: 4 },
    ];
    expect(c.maioresLacunas(cs).map((x) => x.nome)).toEqual(['A', 'C', 'E']);
  });
});
