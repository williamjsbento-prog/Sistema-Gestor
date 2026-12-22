import { criarSupabaseStore } from './supabaseStore';
import { criarLocalStore } from './localStore';
import type { Store } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const permitirDemo = import.meta.env.VITE_PERMITIR_DEMO === 'true';

function criarStore(): Store {
  if (url && chave) {
    const u = new URL(url);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol !== 'https:' && !local) throw new Error('VITE_SUPABASE_URL precisa usar https.');
    return criarSupabaseStore(url, chave);
  }
  // O modo demonstração guarda tudo no navegador e não tem RLS: nunca em produção por engano.
  if (import.meta.env.PROD && !permitirDemo) {
    throw new Error('Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY '
      + '(ou VITE_PERMITIR_DEMO=true para publicar só uma demonstração).');
  }
  return criarLocalStore();
}

/** Supabase quando configurado; senão modo demonstração (localStorage), só em desenvolvimento. */
export const store: Store = criarStore();

export type { Store } from './types';
export { aoMudarTabela } from './eventos';
