import { describe, expect, it } from 'vitest';
import { arvoreSetores, caminhoSetor, motivoNaoMover, setorEDescendentes } from './setores';

const S = [
  { id: 'op', nome: 'Operações', pai_id: null }, { id: 'log', nome: 'Logística', pai_id: 'op' },
  { id: 'exp', nome: 'Expedição', pai_id: 'log' }, { id: 'com', nome: 'Comercial', pai_id: null },
];
describe('setores em árvore', () => {
  it('descendentes incluem o próprio setor', () => expect(setorEDescendentes(S, 'op').sort()).toEqual(['exp', 'log', 'op']));
  it('caminho completo', () => expect(caminhoSetor(S, 'exp')).toBe('Operações › Logística › Expedição'));
  it('ordem de árvore com nível', () =>
    expect(arvoreSetores(S).map((s) => `${s.nivel}${s.id}`)).toEqual(['0com', '0op', '1log', '2exp']));
  it('bloqueia ciclo e excesso de níveis', () => {
    expect(motivoNaoMover(S, 'op', 'exp')).toMatch(/dentro dele mesmo/);
    expect(motivoNaoMover([...S, { id: 'x', nome: 'X', pai_id: 'exp' }], 'com', 'x')).toMatch(/4 níveis/);
    expect(motivoNaoMover(S, 'com', 'exp')).toBeNull();
  });
});
