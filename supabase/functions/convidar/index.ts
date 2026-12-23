// Edge Function "convidar": gera o token do convite e envia o e-mail.
//
// Segurança:
//  - Exige o JWT de quem chama (verify_jwt = true em supabase/config.toml) e confirma, com a RLS,
//    que é Administrador da empresa do convite: o cliente "como usuário" só enxerga o convite se for.
//  - O link do e-mail usa SITE_URL (variável do servidor), nunca um endereço enviado pelo navegador:
//    sem isso, qualquer admin (ou token roubado) mandaria e-mails da empresa com link para um site falso.
//  - O token é aleatório (32 bytes) e só o hash SHA-256 vai para o banco; o admin nunca o vê.
//  - CORS só para SITE_URL; respostas de erro genéricas (detalhes ficam no log da função).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';

// Endereço do site: variável SITE_URL ou, se não existir, o endereço de produção.
const SITE_URL = Deno.env.get('SITE_URL') || 'https://sistema-gestor-xu56.vercel.app';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cors = {
  'Access-Control-Allow-Origin': SITE_URL,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};
const resposta = (status: number, corpo: Record<string, unknown>) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido' });
  if (!SITE_URL?.startsWith('https://') && !SITE_URL?.startsWith('http://localhost')) {
    console.error('SITE_URL ausente ou sem https');
    return resposta(500, { erro: 'Função mal configurada' });
  }

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return resposta(401, { erro: 'Não autenticado' });

  let conviteId: unknown;
  try { ({ convite_id: conviteId } = await req.json()); } catch { return resposta(400, { erro: 'Pedido inválido' }); }
  if (typeof conviteId !== 'string' || !UUID.test(conviteId)) return resposta(400, { erro: 'Pedido inválido' });

  // 1) Autorização pela RLS: só o admin da empresa enxerga o convite.
  const comoUsuario = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data: convite, error } = await comoUsuario.from('convites')
    .select('id, email, nome, aceito_em, expira_em').eq('id', conviteId).maybeSingle();
  if (error || !convite) return resposta(403, { erro: 'Sem permissão' });
  if (convite.aceito_em || new Date(convite.expira_em) < new Date()) return resposta(409, { erro: 'Convite encerrado' });

  // 2) Token novo a cada envio (reenviar invalida o anterior); no banco só o hash.
  const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const tokenHash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { error: e1 } = await admin.from('convite_tokens')
    .upsert({ convite_id: convite.id, token_hash: tokenHash }, { onConflict: 'convite_id' });
  if (e1) { console.error('convite_tokens', e1); return resposta(500, { erro: 'Não foi possível enviar' }); }

  // 3) E-mail pelo Supabase Auth, com link fixo no domínio do app.
  const { error: e2 } = await admin.auth.admin.inviteUserByEmail(convite.email, {
    redirectTo: `${SITE_URL}/convite/${token}`,
    data: { nome: convite.nome },
  });
  if (e2) { console.error('inviteUserByEmail', e2.message); return resposta(400, { erro: 'Não foi possível enviar' }); }

  return resposta(200, { ok: true });
});
