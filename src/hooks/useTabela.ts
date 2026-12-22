import { useCallback, useEffect, useRef, useState } from 'react';
import { store, aoMudarTabela } from '@/store';
import { useAuth } from '@/auth/AuthProvider';
import type { Filtro } from '@/store/types';
import type { Tabela, Tabelas } from '@/types/db';

/** Lê uma tabela e recarrega sozinho quando ela muda. */
export function useTabela<T extends Tabela>(t: T, filtro?: Filtro<T>) {
  const [dados, setDados] = useState<Tabelas[T][]>([]);
  const [carregando, setCarregando] = useState(true);
  const chave = JSON.stringify(filtro ?? {});
  const filtroRef = useRef(filtro);
  filtroRef.current = filtro;

  const recarregar = useCallback(async () => {
    try { setDados(await store.listar(t, filtroRef.current)); }
    finally { setCarregando(false); }
  }, [t, chave]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    recarregar();
    return aoMudarTabela((mudou) => { if (mudou === t) recarregar(); });
  }, [t, recarregar]);

  return { dados, carregando, recarregar };
}

/** Filtros que ficam salvos (por tela) no navegador. */
export function useFiltroSalvo<T extends object>(chaveTela: string, inicial: T) {
  // Por usuário: num computador compartilhado, um não herda os filtros do outro.
  const { sessao } = useAuth();
  const chave = `${sessao?.userId ?? 'anon'}:${chaveTela}`;
  const [valor, setValor] = useState<T>(() => {
    try { return { ...inicial, ...JSON.parse(localStorage.getItem(`filtro:${chave}`) ?? '{}') }; }
    catch { return inicial; }
  });
  useEffect(() => { localStorage.setItem(`filtro:${chave}`, JSON.stringify(valor)); }, [chave, valor]);
  return [valor, setValor] as const;
}
