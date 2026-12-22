import { describe, expect, it } from 'vitest';
import * as f from './ferramentas';

describe('Ishikawa e 5 Porquês', () => {
  it('6M e causas raiz', () => {
    const d = f.ishikawaVazio('Atraso');
    expect(d.categorias.map((c) => c.nome)).toEqual(f.CATEGORIAS_6M);
    d.categorias[0].causas.push({ id: '1', texto: 'Sem padrão', raiz: true }, { id: '2', texto: 'Outra' });
    expect(f.causasRaiz(d)).toEqual([{ id: '1', texto: 'Sem padrão', raiz: true, categoria: 'Método' }]);
  });
  it('causa raiz sugerida é a última resposta', () => {
    const d = f.cincoPorquesVazio('X');
    d.porques[0].resposta = 'a'; d.porques[2].resposta = ' c ';
    expect(f.causaRaizSugerida(d)).toBe('c');
  });
});

describe('processos', () => {
  it('monta o fluxo a partir de etapas', () => {
    const d = f.processoDeEtapas('Vendas: Receber pedido\nFinanceiro: ? Crédito aprovado\nExpedição: Separar\n[doc] Nota fiscal');
    expect(d.raias.map((r) => r.nome)).toEqual(['Vendas', 'Financeiro', 'Expedição']);
    expect(d.nos.map((n) => n.tipo)).toEqual(['inicio', 'tarefa', 'decisao', 'tarefa', 'documento', 'fim']);
    expect(d.ligacoes).toHaveLength(5);
    expect(d.ligacoes[2].texto).toBe('Sim');
    expect(f.raiaDoNo(d.nos[2], d.raias)).toBe(1);
    expect(f.raiaDoNo(d.nos[4], d.raias)).toBe(2); // sem raia: fica na raia da etapa anterior
  });
  it('rota ortogonal sai pelo lado certo', () => {
    const a = f.criarNo('tarefa', 0, 0), b = f.criarNo('tarefa', 300, 100);
    const r = f.rotaLigacao(a, b);
    expect(r.pontos[0]).toEqual([150, 32]);
    expect(r.pontos[r.pontos.length - 1]).toEqual([300, 132]);
    expect(r.pontos).toHaveLength(4);
  });
  it('validação aponta problemas comuns', () => {
    const d = f.processoVazio();
    d.nos.push({ ...f.criarNo('decisao', 0, 0, 'Ok?'), id: 'd' });
    const av = f.validarProcesso(d);
    expect(av).toContain('O processo não tem evento de início.');
    expect(av.some((a) => a.includes('pelo menos 2 caminhos'))).toBe(true);
    expect(f.validarProcesso(f.processoDeEtapas('A\nB'))).toEqual([]);
  });
});
