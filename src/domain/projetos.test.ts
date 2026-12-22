import { describe, expect, it } from 'vitest';
import * as p from './projetos';
import type { AcaoStatus } from '@/types/db';

const HOJE = '2026-06-15';
const acao = (status: AcaoStatus, pct: number, fim: string | null = '2026-12-31', inicio: string | null = '2026-01-01') =>
  ({ status, pct_conclusao: pct, fim, inicio });
const ini = (o: Partial<{ status_manual: null | 'cancelado' | 'rascunho'; inicio: string | null; fim: string | null }> = {}) =>
  ({ status_manual: null, inicio: null, fim: null, ...o });

describe('etapa do projeto', () => {
  it('vem das ações; cancelado é manual', () => {
    expect(p.etapaProjeto(ini(), [])).toBe('Não iniciado');
    expect(p.etapaProjeto(ini(), [acao('Não Iniciado', 0)])).toBe('Não iniciado');
    expect(p.etapaProjeto(ini(), [acao('Em Andamento', 10), acao('Não Iniciado', 0)])).toBe('Em andamento');
    expect(p.etapaProjeto(ini(), [acao('Concluído', 100), acao('Cancelado', 0)])).toBe('Concluído');
    expect(p.etapaProjeto(ini({ status_manual: 'cancelado' }), [acao('Concluído', 100)])).toBe('Cancelado');
  });
});

describe('prazo do projeto', () => {
  it('usa as datas planejadas e, sem elas, as das ações', () => {
    expect(p.prazoProjeto(ini({ fim: '2026-06-01' }), [acao('Em Andamento', 50, '2026-12-01')], HOJE)).toBe('Atrasado');
    expect(p.prazoProjeto(ini(), [acao('Em Andamento', 50, '2026-06-01')], HOJE)).toBe('Atrasado');
    expect(p.prazoProjeto(ini({ fim: '2026-06-25' }), [], HOJE)).toBe('Atenção');
    expect(p.prazoProjeto(ini({ fim: '2026-09-25' }), [], HOJE)).toBe('No prazo');
    expect(p.prazoProjeto(ini(), [], HOJE)).toBe('Sem data');
    expect(p.prazoProjeto(ini({ fim: '2026-01-01' }), [acao('Concluído', 100)], HOJE)).toBe('Concluído');
  });
  it('% do tempo decorrido', () => {
    expect(p.pctTempo('2026-06-01', '2026-06-29', HOJE)).toBe(50);
    expect(p.pctTempo('2026-07-01', '2026-08-01', HOJE)).toBe(0);
    expect(p.pctTempo(null, '2026-08-01', HOJE)).toBeNull();
  });
});

describe('matriz e código', () => {
  it('prioridade vem do quadrante', () => {
    expect(p.prioridadeDoQuadrante('Rápido Ganho')).toBe('Alta');
    expect(p.prioridadeDoQuadrante('Alta Prioridade')).toBe('Alta');
    expect(p.prioridadeDoQuadrante('On Hold')).toBe('Baixa');
  });
  it('próximo código P###', () => {
    expect(p.proximoCodigo([])).toBe('P001');
    expect(p.proximoCodigo(['P009', 'P02-EX', 'X'])).toBe('P010');
  });
});

describe('kanban', () => {
  it('cancelar e reativar', () => {
    expect(p.transicaoKanban('Em andamento', 'Cancelado', [])).toMatchObject({ tipo: 'ok', statusManual: 'cancelado' });
    expect(p.transicaoKanban('Cancelado', 'Em andamento', [acao('Em Andamento', 20)])).toEqual({ tipo: 'ok', statusManual: null });
  });
  it('concluir exige ações e pede confirmação', () => {
    expect(p.transicaoKanban('Não iniciado', 'Concluído', []).tipo).toBe('bloqueado');
    const t = p.transicaoKanban('Em andamento', 'Concluído', [acao('Em Andamento', 20), acao('Concluído', 100)]);
    expect(t).toMatchObject({ tipo: 'ok', concluirAcoes: true });
    expect(t.tipo === 'ok' && t.confirmar).toContain('a ação em aberto');
  });
  it('iniciar coloca a primeira ação em andamento; voltar não é permitido', () => {
    expect(p.transicaoKanban('Não iniciado', 'Em andamento', [acao('Não Iniciado', 0)])).toMatchObject({ tipo: 'ok', iniciarAcao: true });
    expect(p.transicaoKanban('Em andamento', 'Não iniciado', [acao('Em Andamento', 10)]).tipo).toBe('bloqueado');
    expect(p.transicaoKanban('Concluído', 'Em andamento', [acao('Concluído', 100)]).tipo).toBe('bloqueado');
  });
});

describe('pontos de atenção', () => {
  const proj = (id: string, fim: string, pct: number, resp = 'u1', atualizado = '2026-06-10') => {
    const acoes = [acao(pct >= 100 ? 'Concluído' : 'Em Andamento', pct, fim, '2026-01-01')];
    return { id, nome: id, responsavel_id: resp, atualizado_em: atualizado, resumo: p.resumoProjeto(ini({ inicio: '2026-01-01', fim }), acoes, HOJE) };
  };
  it('agrupa atrasados, prazo próximo, ritmo, parados e concentração', () => {
    const g = p.pontosAtencao([
      proj('A', '2026-06-01', 40), proj('B', '2026-06-20', 90), proj('C', '2026-08-01', 10),
      proj('D', '2026-12-31', 50, 'u2', '2026-04-01'), proj('E', '2026-12-31', 100),
    ], HOJE, () => 'Ana');
    const ids = Object.fromEntries(g.map((x) => [x.id, x.itens.map((i) => i.id)]));
    expect(ids.atrasados).toEqual(['A']);
    expect(ids.prazo).toEqual(['B']);
    expect(ids.ritmo).toEqual(['A', 'C']);
    expect(ids.parados).toEqual(['D']);
    expect(ids.concentracao).toEqual(['A', 'B', 'C']);
  });
});

describe('mapa', () => {
  it('avanço do objetivo ignora cancelados', () => {
    expect(p.avancoObjetivo([{ pct: 20, etapa: 'Em andamento' }, { pct: 60, etapa: 'Em andamento' }, { pct: 0, etapa: 'Cancelado' }])).toBe(40);
    expect(p.avancoObjetivo([])).toBeNull();
  });
  it('não liga seta repetida, invertida ou para si', () => {
    const r = [{ origem_id: 'a', destino_id: 'b' }];
    expect(p.podeLigar('a', 'a', r)).toBeTruthy();
    expect(p.podeLigar('a', 'b', r)).toBeTruthy();
    expect(p.podeLigar('b', 'a', r)).toBeTruthy();
    expect(p.podeLigar('a', 'c', r)).toBeNull();
  });
});

describe('KPI × plano', () => {
  it('situação de cada KPI', () => {
    expect(p.situacaoKpiPlano('cinza', [])).toBe('Sem dados');
    expect(p.situacaoKpiPlano('verde', [])).toBe('Na meta');
    expect(p.situacaoKpiPlano('vermelho', [])).toBe('Sem plano');
    expect(p.situacaoKpiPlano('amarelo', [{ etapa: 'Em andamento' }])).toBe('Plano em andamento');
    expect(p.situacaoKpiPlano('vermelho', [{ etapa: 'Concluído' }])).toBe('Plano concluído sem efeito');
  });
  it('efeito do plano compara antes e depois do início', () => {
    const serie = [1, 2, 3, 4, 5, 6].map((m, i) => ({ ano: 2026, mes: m, resultado: [50, 52, 51, 60, 65, null][i] }));
    const e = p.efeitoPlano(serie, '2026-04-10', 'Maior Melhor');
    expect(e.antes).toBe(51); expect(e.depois).toBe(62.5); expect(e.melhorou).toBe(true);
    expect(p.efeitoPlano(serie, '2026-04-10', 'Menor Melhor').melhorou).toBe(false);
    expect(p.efeitoPlano(serie, null, 'Maior Melhor').melhorou).toBeNull();
    expect(p.efeitoPlano(serie, '2025-01-01', 'Maior Melhor').melhorou).toBeNull();
  });
});
