/**
 * Utilitários de segurança do lado do cliente. O servidor valida de novo (CHECKs e RLS);
 * aqui é para orientar o usuário e não renderizar nada perigoso.
 */

// ---------- Política de senha (igual a supabase/config.toml) ----------
export const SENHA_MINIMO = 10;
/** Devolve o problema da senha, ou null se ela atende à política. */
export function problemaSenha(senha: string, email = ''): string | null {
  if (senha.length < SENHA_MINIMO) return `A senha precisa ter pelo menos ${SENHA_MINIMO} caracteres.`;
  if (!/[a-z]/.test(senha) || !/[A-Z]/.test(senha) || !/\d/.test(senha)) {
    return 'Use letras maiúsculas, minúsculas e números.';
  }
  const local = email.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && senha.toLowerCase().includes(local)) return 'A senha não pode conter o seu e-mail.';
  return null;
}

// ---------- URLs ----------
/** Só links http(s) viram <a href>. Bloqueia javascript:, data:, vbscript: etc. */
export function urlSegura(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch { return null; }
}

/** Imagens: https (Storage), ou data:/blob: de imagem gerados pelo próprio app. */
export function urlImagemSegura(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) return url;
  if (url.startsWith('blob:')) return url;
  try { return new URL(url).protocol === 'https:' ? url : null; } catch { return null; }
}

// ---------- Erros ----------
const ERROS_CONHECIDOS: [RegExp, string][] = [
  [/LIMITE_EXEMPLO/, 'Os dados de exemplo já foram carregados. Apague-os antes de carregar de novo.'],
  [/REFERENCIA_INVALIDA/, 'Um dos itens escolhidos não pertence à sua empresa.'],
  [/RECURSO_PROFISSIONAL/, 'Disponível no Profissional.'],
  [/row-level security|permission denied|42501/i, 'Você não tem permissão para isso.'],
  [/violates check constraint/i, 'Algum campo tem um valor inválido.'],
  [/duplicate key/i, 'Já existe um item igual.'],
  [/JWT expired|invalid JWT|refresh token/i, 'Sua sessão expirou. Entre de novo.'],
];

/**
 * Converte um erro técnico numa frase para o usuário, sem expor detalhes do banco
 * (nomes de tabelas, colunas e SQL). Mensagens que o próprio banco escreveu em português
 * (RAISE EXCEPTION das funções de negócio, código P0001) passam como estão.
 */
export function mensagemSegura(e: { message?: string; code?: string } | null | undefined): string {
  const msg = e?.message ?? '';
  for (const [re, texto] of ERROS_CONHECIDOS) if (re.test(msg) || (e?.code && re.test(e.code))) return texto;
  if (e?.code === 'P0001' && msg && msg.length < 200) return msg;
  return 'Não foi possível concluir. Tente de novo em instantes.';
}
