import { useMemo } from 'react';
import { useTabela } from './useTabela';
import { arvoreSetores, caminhoSetor } from '@/domain/setores';

/** Mapas id → nome usados em quase todas as listas. */
export function useNomes() {
  const { dados: usuarios } = useTabela('usuarios');
  const { dados: brutos } = useTabela('setores');
  // Em listas e filtros o setor aparece com o caminho completo ("Operações › Logística"), em ordem de árvore.
  const setores = useMemo(() => arvoreSetores(brutos).map((s) => ({ ...s, nome: caminhoSetor(brutos, s.id) })), [brutos]);
  const { dados: objetivos } = useTabela('objetivos');
  return useMemo(() => ({
    usuarios, setores, objetivos,
    pessoa: (id: string | null) => usuarios.find((u) => u.id === id)?.nome ?? '—',
    setor: (id: string | null) => setores.find((s) => s.id === id),
    objetivo: (id: string | null) => objetivos.find((o) => o.id === id)?.titulo ?? '—',
  }), [usuarios, setores, objetivos]);
}
