import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type { SessaoAuth, Store } from './types';
import { avisarMudanca } from './eventos';
import { mensagemErroPlano } from '@/domain/planos';
import { mensagemSegura } from '@/lib/seguranca';
/** Tabelas sem coluna id (chave composta): a paginação não ordena por id. */
const SEM_ID: string[] = ['identidade', 'matriz', 'carreira', 'iniciativa_kpis', 'iniciativa_objetivos'];

/**
 * Erros do banco viram frases simples. O detalhe técnico vai só para o console em
 * desenvolvimento: nada de nomes de tabela, coluna ou SQL na tela (nem em produção no console).
 */
function erro(e: { message: string; code?: string } | null): void {
  if (!e) return;
  if (import.meta.env.DEV) console.error('[supabase]', e);
  throw new Error(mensagemErroPlano(e.message) ?? mensagemSegura(e));
}

/**
 * Nunca a chave secreta no navegador: a service role ignora toda a RLS.
 * Aceita só a chave pública (anon / publishable).
 */
export function verificarChavePublica(chave: string): void {
  if (chave.startsWith('sb_secret_')) throw new Error('Chave secreta do Supabase no front-end. Use a chave pública.');
  const partes = chave.split('.');
  if (partes.length === 3) {
    try {
      const payload = JSON.parse(atob(partes[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role && payload.role !== 'anon') throw new Error('Chave service_role no front-end. Use a chave anon.');
    } catch (e) {
      if (e instanceof Error && e.message.includes('front-end')) throw e;
    }
  }
}

const paraSessao = (s: Session | null): SessaoAuth | null => {
  const u = s?.user;
  if (!u) return null;
  const meta = u.user_metadata ?? {};
  return {
    userId: u.id, email: u.email ?? '',
    empresaPendente: typeof meta.empresa_pendente === 'string'
      ? { empresa: meta.empresa_pendente, nome: String(meta.nome ?? ''), codigo: meta.codigo ?? undefined, login: meta.login ?? undefined } : undefined,
  };
};

export function criarSupabaseStore(url: string, chave: string): Store {
  verificarChavePublica(chave);
  const sb: SupabaseClient = createClient(url, chave, {
    // PKCE: o código que volta no link de e-mail não serve sem o segredo guardado neste navegador.
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  const store: Store = {
    modo: 'supabase',

    async sessao() { return paraSessao((await sb.auth.getSession()).data.session); },
    async entrar({ empresa, usuario, senha }) {
      // Mesma mensagem para empresa, usuário ou senha errados: não revela quem tem conta.
      const NEGADO = 'Empresa, usuário ou senha incorretos.';
      const codigo = empresa.trim().toLowerCase();
      if (usuario.includes('@')) {
        const { error } = await sb.auth.signInWithPassword({ email: usuario.trim(), password: senha });
        if (error) {
          if (/not confirmed/i.test(error.message)) throw new Error('Confirme seu e-mail pelo link que enviamos antes de entrar.');
          if (error.status === 429) throw new Error('Muitas tentativas. Aguarde alguns minutos.');
          throw new Error(NEGADO);
        }
        // Senha certa, mas de outra empresa: sai na hora.
        const { data } = await sb.rpc('confere_empresa', { p_codigo: codigo });
        if (data !== true) { await sb.auth.signOut({ scope: 'local' }); throw new Error(NEGADO); }
        return;
      }
      // Nome de usuário: a Edge Function resolve o e-mail no servidor (nunca chega ao navegador).
      const { data, error } = await sb.functions.invoke('entrar', { body: { empresa: codigo, usuario: usuario.trim().toLowerCase(), senha } });
      if (error) {
        const status = (error as { context?: Response }).context?.status;
        throw new Error(status === 429 ? 'Muitas tentativas. Aguarde alguns minutos.' : NEGADO);
      }
      const { error: e2 } = await sb.auth.setSession(data as { access_token: string; refresh_token: string });
      if (e2) throw new Error(NEGADO);
    },
    async criarConta({ empresa, nome, codigo, login, email, senha }) {
      const { data, error } = await sb.auth.signUp({
        email, password: senha,
        options: { data: { empresa_pendente: empresa, nome, codigo: codigo ?? null, login: login ?? null }, emailRedirectTo: `${location.origin}/` },
      });
      if (error) {
        if (/password/i.test(error.message)) throw new Error('A senha não atende à política de segurança.');
        erro(error);
      }
      // Com confirmação de e-mail ligada (recomendado), não há sessão ainda.
      if (!data.session) return 'confirmar_email';
      erro((await sb.rpc('criar_empresa', { p_nome_empresa: empresa, p_nome_usuario: nome, p_codigo: codigo ?? null, p_login: login ?? null })).error);
      await sb.auth.updateUser({ data: { empresa_pendente: null } });
      return 'pronto';
    },
    async concluirCadastro({ empresa, nome, codigo, login }) {
      erro((await sb.rpc('criar_empresa', { p_nome_empresa: empresa, p_nome_usuario: nome, p_codigo: codigo ?? null, p_login: login ?? null })).error);
      await sb.auth.updateUser({ data: { empresa_pendente: null } });
    },
    async sair() { await sb.auth.signOut({ scope: 'local' }); },
    async esqueciSenha(email) {
      // Erros são ignorados de propósito: a tela sempre diz "se o e-mail existir, enviamos".
      await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/redefinir-senha` });
    },
    async trocarSenha(nova) {
      const { error } = await sb.auth.updateUser({ password: nova });
      if (error) {
        if (/reauthenticat|nonce/i.test(error.message)) throw new Error('Por segurança, entre de novo antes de trocar a senha.');
        if (/password/i.test(error.message)) throw new Error('A senha não atende à política de segurança.');
        erro(error);
      }
    },
    aoMudarSessao(cb) {
      const { data } = sb.auth.onAuthStateChange((_ev, s) => cb(paraSessao(s)));
      return () => data.subscription.unsubscribe();
    },

    async listar(t, filtro = {}) {
      // O Supabase devolve no máximo 1000 linhas por consulta: busca em páginas (Finanças passa disso).
      const PAGINA = 1000; const todas: unknown[] = [];
      for (let de = 0; ; de += PAGINA) {
        let q = sb.from(t).select('*');
        for (const [k, v] of Object.entries(filtro)) q = v === null ? q.is(k, null) : q.eq(k, v as never);
        if (!SEM_ID.includes(t)) q = q.order('id');
        const { data, error } = await q.range(de, de + PAGINA - 1);
        erro(error);
        todas.push(...(data ?? []));
        if (!data || data.length < PAGINA || de > 200_000) break;
      }
      return todas as never;
    },
    async inserir(t, linha) {
      const { data, error } = await sb.from(t).insert(linha as never).select().single();
      erro(error);
      avisarMudanca(t);
      return data as never;
    },
    async atualizar(t, onde, patch) {
      if (!Object.keys(onde).length) throw new Error('Atualização sem filtro bloqueada.');
      let q = sb.from(t).update(patch as never);
      for (const [k, v] of Object.entries(onde)) q = q.eq(k, v as never);
      erro((await q).error);
      avisarMudanca(t);
    },
    async remover(t, onde) {
      if (!Object.keys(onde).length) throw new Error('Exclusão sem filtro bloqueada.');
      let q = sb.from(t).delete();
      for (const [k, v] of Object.entries(onde)) q = q.eq(k, v as never);
      erro((await q).error);
      avisarMudanca(t);
    },
    async rpc(fn, args) {
      const { data, error } = await sb.rpc(fn, args);
      erro(error);
      if (fn === 'criar_convite') avisarMudanca('convites');
      if (fn === 'trocar_plano') avisarMudanca('empresas');
      if (fn.startsWith('doc_')) (['documentos', 'documento_versoes', 'documento_aprovacoes'] as const).forEach(avisarMudanca);
      if (fn.startsWith('consultoria_')) (['consultoria_clientes', 'consultoria_achados', 'consultoria_expectativas'] as const).forEach(avisarMudanca);
      if (fn === 'financeiro_importar') avisarMudanca('financeiro_lancamentos');
      return data as never;
    },
    async funcao(nome, corpo) {
      const { error } = await sb.functions.invoke(nome, { body: corpo });
      if (error) {
        if (import.meta.env.DEV) console.error('[função]', error);
        throw new Error('Não foi possível concluir. Tente de novo em instantes.');
      }
    },
    async chamar(nome, corpo) {
      const { data, error } = await sb.functions.invoke(nome, { body: corpo });
      if (error) {
        let msg = 'Não foi possível concluir. Tente de novo em instantes.';
        try { const j = await (error as { context?: Response }).context?.json(); if (j?.erro && typeof j.erro === 'string') msg = j.erro.slice(0, 300); } catch { /* corpo não é JSON */ }
        throw new Error(msg);
      }
      return data;
    },
    assinarLinha(t, id, cb) {
      const canal = sb.channel(`linha:${t}:${id}`)
        .on('postgres_changes' as never, { event: 'UPDATE', schema: 'public', table: t, filter: `id=eq.${id}` }, (p: { new: unknown }) => cb(p.new as never))
        .subscribe();
      return () => { void sb.removeChannel(canal); };
    },
    sala(topico, eu, aoMudarPresenca, aoReceber) {
      const canal = sb.channel(topico, { config: { private: true, presence: { key: eu.id }, broadcast: { self: false } } });
      canal.on('presence', { event: 'sync' }, () => {
        const estado = canal.presenceState<{ id: string; nome: string; cor: string }>();
        aoMudarPresenca(Object.values(estado).map((l) => l[0]).filter(Boolean).map(({ id, nome, cor }) => ({ id, nome, cor })));
      });
      if (aoReceber) canal.on('broadcast', { event: '*' }, (m) => aoReceber(m.event, (m.payload ?? {}) as Record<string, unknown>, String((m.payload as { de?: string })?.de ?? '')));
      canal.subscribe((st) => { if (st === 'SUBSCRIBED') void canal.track(eu); });
      return {
        enviar(evento, dados) { void canal.send({ type: 'broadcast', event: evento, payload: { ...dados, de: eu.id } }); },
        sair() { void sb.removeChannel(canal); },
      };
    },
    async enviarArquivo(caminho, arquivo) {
      erro((await sb.storage.from('logos').upload(caminho, arquivo, { upsert: true, contentType: 'image/png', cacheControl: '3600' })).error);
      return sb.storage.from('logos').getPublicUrl(caminho).data.publicUrl + `?v=${Date.now()}`;
    },
    async enviarAnexo(caminho, arquivo, bucket = 'documentos') {
      erro((await sb.storage.from(bucket).upload(caminho, arquivo, { upsert: false, contentType: arquivo.type || undefined })).error);
    },
    async linkAnexo(caminho, bucket = 'documentos') {
      const { data, error } = await sb.storage.from(bucket).createSignedUrl(caminho, 300);
      erro(error);
      return data!.signedUrl;
    },
  };
  return store;
}
