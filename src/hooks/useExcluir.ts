import { store } from '@/store';
import { useAviso } from '@/components/ui';
import type { Tabela, Tabelas } from '@/types/db';
import type { Filtro } from '@/store/types';

/** Excluir sem caixa de confirmação, com "Desfazer" por 5 segundos (reinsere a linha). */
export function useExcluir() {
  const { excluido, erro } = useAviso();
  return async <T extends Tabela>(t: T, onde: Filtro<T>, rotulo: string) => {
    try {
      const copia = await store.listar(t, onde);
      await store.remover(t, onde);
      excluido(`${rotulo} excluído`, async () => {
        for (const linha of copia) await store.inserir(t, linha as Partial<Tabelas[T]>);
      });
    } catch (e) { erro((e as Error).message); }
  };
}
