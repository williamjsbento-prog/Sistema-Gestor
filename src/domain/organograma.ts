/** Organograma: a árvore de setores com as pessoas de cada um. */
import type { Perfil } from '@/types/db';

type SetorO = { id: string; nome: string; cor: string; pai_id: string | null };
type PessoaO = { id: string; nome: string; perfil: Perfil; setor_id: string | null; ativo: boolean };
export interface NoOrganograma<S, P> { setor: S; pessoas: P[]; filhos: NoOrganograma<S, P>[]; total: number }

const ORDEM_PERFIL: Record<Perfil, number> = { admin: 0, gestor: 1, membro: 2, leitor: 3 };
export const ordenarPessoas = <P extends PessoaO>(ps: P[]) =>
  [...ps].sort((a, b) => ORDEM_PERFIL[a.perfil] - ORDEM_PERFIL[b.perfil] || a.nome.localeCompare(b.nome, 'pt-BR'));

/** Monta a árvore só com pessoas ativas; `total` conta as pessoas do setor e de todos os subsetores. */
export function montarOrganograma<S extends SetorO, P extends PessoaO>(setores: S[], pessoas: P[]) {
  const ativos = pessoas.filter((p) => p.ativo);
  const ids = new Set(setores.map((s) => s.id));
  const montar = (pai: string | null, nivel: number): NoOrganograma<S, P>[] => nivel > 10 ? [] : setores
    .filter((s) => s.pai_id === pai || (pai === null && s.pai_id !== null && !ids.has(s.pai_id)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map((setor) => {
      const filhos = montar(setor.id, nivel + 1);
      const doSetor = ordenarPessoas(ativos.filter((p) => p.setor_id === setor.id));
      return { setor, pessoas: doSetor, filhos, total: doSetor.length + filhos.reduce((t, f) => t + f.total, 0) };
    });
  const raiz = montar(null, 0);
  const semSetor = ordenarPessoas(ativos.filter((p) => !p.setor_id || !ids.has(p.setor_id)));
  return { raiz, semSetor, totalPessoas: ativos.length };
}
