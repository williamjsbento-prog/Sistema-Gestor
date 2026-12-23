import { criarSupabaseStore } from './supabaseStore';
import { criarLocalStore } from './localStore';
import type { Store } from './types';

// Projeto Supabase de produção. A chave anon é pública por natureza (vai para o navegador de
// qualquer forma); a segurança está na RLS. Usada quando as variáveis do build faltam ou
// chegam corrompidas (ex.: chave colada com "•••" de um campo mascarado).
const URL_PADRAO = 'https://ivzwefcpudkxcgxkmtft.supabase.co';
const CHAVE_PADRAO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml2endlZmNwdWRreGNneGttdGZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc4OTI3MTEsImV4cCI6MjExMzQ2ODcxMX0.xv1fpjK0SIgFqO5Xp8NoJdOmIpmMJ2cgmKrcNNBXuhA';
const CHAVE_VALIDA = /^(eyJ[\w-]+\.[\w-]+\.[\w-]+|sb_publishable_[\w-]+)$/;

const urlEnv = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const chaveEnv = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
const envOk = !!urlEnv && !!chaveEnv && CHAVE_VALIDA.test(chaveEnv);
const url: string | undefined = envOk ? urlEnv : (import.meta.env.PROD ? URL_PADRAO : undefined);
const chave: string | undefined = envOk ? chaveEnv : (import.meta.env.PROD ? CHAVE_PADRAO : undefined);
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
