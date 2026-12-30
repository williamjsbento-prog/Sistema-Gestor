import { describe, expect, it } from 'vitest';
import { montarOrganograma } from './organograma';

const setores = [
  { id: 'dir', nome: 'Diretoria', cor: '#000', pai_id: null },
  { id: 'op', nome: 'Operações', cor: '#000', pai_id: 'dir' },
  { id: 'adm', nome: 'Administrativo', cor: '#000', pai_id: 'dir' },
  { id: 'orf', nome: 'Órfão', cor: '#000', pai_id: 'sumiu' },
];
const p = (id: string, setor_id: string | null, perfil: 'admin' | 'gestor' | 'membro' | 'leitor' = 'membro', ativo = true) => ({ id, nome: id, perfil, setor_id, ativo });

describe('organograma', () => {
  it('monta a árvore com totais, gestor primeiro, sem inativos', () => {
    const o = montarOrganograma(setores, [p('zé', 'op'), p('ana', 'op', 'gestor'), p('bia', 'adm'), p('caio', 'dir', 'admin'), p('fora', 'op', 'membro', false), p('davi', null)]);
    expect(o.raiz.map((n) => n.setor.id)).toEqual(['dir', 'orf']);
    const dir = o.raiz[0];
    expect(dir.total).toBe(4);
    expect(dir.filhos.map((f) => f.setor.nome)).toEqual(['Administrativo', 'Operações']);
    expect(dir.filhos[1].pessoas.map((x) => x.id)).toEqual(['ana', 'zé']);
    expect(o.semSetor.map((x) => x.id)).toEqual(['davi']);
    expect(o.totalPessoas).toBe(5);
  });
});
