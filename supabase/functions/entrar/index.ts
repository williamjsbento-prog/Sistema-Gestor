// Edge Function "entrar": login por EMPRESA + NOME DE USUÁRIO + SENHA.
// (Quem digita o e-mail no campo "Usuário" entra direto pelo Supabase Auth, sem passar aqui.)
//
// Segurança:
//  - Pública (verify_jwt = false), mas só devolve sessão para quem acerta empresa + usuário + senha.
//  - O e-mail nunca sai daqui: é resolvido com a service role e usado só no servidor.
//  - Mesma resposta e tempo parecido para empresa, usuário ou senha errados (não revela quem existe).
//  - Freio próprio: 10 tentativas / 15 min por usuário e por IP (tabela tentativas_login).
//  - CORS só para SITE_URL.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';

// Endereço do site: variável SITE_URL ou, se não existir, o endereço de produção.
const SITE_URL = Deno.env.get('SITE_URL') || 'https://sistema-gestor-xu56.vercel.app';
const cors = {
  'Access-Control-Allow-Origin': SITE_URL,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};
const resposta = (status: number, corpo: Record<string, unknown>) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const NEGADO = { erro: 'Empresa, usuário ou senha incorretos.' };
const CODIGO = /^[a-z0-9][a-z0-9-]{2,29}$/;
const LOGIN = /^[a-z0-9][a-z0-9._-]{1,39}$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido' });

  let corpo: { empresa?: unknown; usuario?: unknown; senha?: unknown };
  try { corpo = await req.json(); } catch { return resposta(400, { erro: 'Pedido inválido' }); }
  const empresa = String(corpo.empresa ?? '').trim().toLowerCase();
  const usuario = String(corpo.usuario ?? '').trim().toLowerCase();
  const senha = String(corpo.senha ?? '');
  if (!CODIGO.test(empresa) || !LOGIN.test(usuario) || !senha || senha.length > 200) return resposta(401, NEGADO);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'sem-ip';
  for (const chave of [`u:${empresa}:${usuario}`, `ip:${ip}`]) {
    const { data: ok } = await admin.rpc('registrar_tentativa_login', { p_chave: chave });
    if (ok === false) return resposta(429, { erro: 'Muitas tentativas. Aguarde alguns minutos.' });
  }

  const { data: email } = await admin.rpc('email_para_login', { p_codigo: empresa, p_login: usuario });
  // Sem usuário, tenta mesmo assim com um e-mail inexistente: o tempo de resposta fica igual.
  const alvo = typeof email === 'string' && email ? email : `${crypto.randomUUID()}@invalido.gestor`;

  const anon = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email: alvo, password: senha });
  if (error || !data.session || !email) return resposta(401, NEGADO);

  return resposta(200, { access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
