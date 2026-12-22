import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { store, aoMudarTabela } from '@/store';
import type { SessaoAuth } from '@/store/types';
import type { Empresa, Usuario } from '@/types/db';
import { setorEDescendentes } from '@/domain/setores';

interface Ctx {
  sessao: SessaoAuth | null;
  eu: Usuario | null;
  empresa: Empresa | null;
  carregando: boolean;
  recarregar: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<SessaoAuth | null>(null);
  const [eu, setEu] = useState<Usuario | null>(null);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async (s: SessaoAuth | null) => {
    setSessao(s);
    if (!s) { setEu(null); setEmpresa(null); setCarregando(false); return; }
    try {
      let [u] = await store.listar('usuarios', { id: s.userId });
      // Cadastro que esperava a confirmação do e-mail: cria a empresa no primeiro login.
      if (!u && s.empresaPendente) {
        await store.concluirCadastro(s.empresaPendente);
        [u] = await store.listar('usuarios', { id: s.userId });
      }
      const [e] = u ? await store.listar('empresas', { id: u.empresa_id }) : [];
      if (u?.setor_id) u = { ...u, setores_geridos: setorEDescendentes(await store.listar('setores'), u.setor_id) };
      setEu(u ?? null); setEmpresa(e ?? null);
    } catch {
      setEu(null); setEmpresa(null);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    store.sessao().then(carregar);
    const off1 = store.aoMudarSessao(carregar);
    const off2 = aoMudarTabela((t) => { if (t === 'usuarios' || t === 'empresas' || t === 'setores') store.sessao().then(carregar); });
    return () => { off1(); off2(); };
  }, [carregar]);

  const recarregar = useCallback(async () => carregar(await store.sessao()), [carregar]);

  return <AuthCtx.Provider value={{ sessao, eu, empresa, carregando, recarregar }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

/** Atalho para telas que só existem com login: eu e empresa nunca são nulos. */
export function useEu() {
  const { eu, empresa } = useAuth();
  if (!eu || !empresa) throw new Error('useEu fora de rota autenticada');
  return { eu, empresa, plano: empresa.plano };
}
