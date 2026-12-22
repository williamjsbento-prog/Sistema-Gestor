import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

/**
 * Content Security Policy no build (equivalente às CSP Trusted Sites do Salesforce).
 * Só a própria origem e o projeto Supabase: bloqueia script injetado, envio de dados para
 * domínios de terceiros e imagens "rastreadoras". Fica fora do `vite dev` porque o HMR usa
 * scripts inline. frame-ancestors (anti-clickjacking) não funciona em <meta>: vai nos
 * cabeçalhos do servidor (public/_headers e vercel.json).
 */
function csp(supabaseUrl: string | undefined): Plugin {
  const host = supabaseUrl ? new URL(supabaseUrl).host : '';
  const supa = host ? ` https://${host}` : '';
  const ws = host ? ` wss://${host}` : '';
  const politica = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    `img-src 'self' data: blob:${supa}`,
    `connect-src 'self'${supa}${ws}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
    "worker-src 'self' blob:",
    'upgrade-insecure-requests',
  ].join('; ');
  return {
    name: 'gestor-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${politica}" />`),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), csp(env.VITE_SUPABASE_URL)],
    resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
    build: { sourcemap: false }, // não publica o código-fonte original
    test: { environment: 'node' },
  } as never;
});
