# Segurança do Gestor

Revisão feita com base no **Secure Coding Guide** e no checklist do **AppExchange Security Review** do Salesforce, com cada prática traduzida para a stack do Gestor (React + Supabase/Postgres). A coluna "Onde" aponta o código; "Teste" indica a cobertura automatizada.

Testes: `npm test` (32 testes de front-end) e `supabase test db` (36 testes de banco em `supabase/tests/`).

## 1. Mapa das práticas

| Prática Salesforce | No Gestor | Onde | Teste |
|---|---|---|---|
| **Sharing** (`with sharing`) — o usuário só vê os registros a que tem acesso | RLS forçada (`force row level security`) em todas as tabelas: empresa, perfil e setor; Meu espaço só do dono | `0002_rls.sql` | `rls.test.sql` |
| **`without sharing` com critério** — código privilegiado revisado | Toda função `SECURITY DEFINER` tem `search_path` fixo e checa o perfil (`is_admin()`) antes de agir; as que não precisam ser chamadas pela API ficam sem `EXECUTE` | `0003`, `0004` §7 | `seguranca.test.sql` |
| **CRUD** — checar permissão de objeto antes de criar/editar/excluir | Privilégios por tabela: `empresas`, `usuarios` e `convites` não aceitam `INSERT` direto (só por funções); ninguém usa `TRUNCATE` (que ignora a RLS) | `0004` §2 | ✅ |
| **FLS** — permissão por campo | Privilégio **por coluna**: `empresa_id`, `usuario_id`, `id` e `exemplo` não se editam; `empresas.plano` só por `trocar_plano()`; `usuarios.email` só pelo Auth; perfil, setor e situação só pelo admin (gatilho) | `0004` §2, `0002` | ✅ |
| **IDOR** — não confiar em IDs vindos do cliente | Gatilho garante que toda referência (responsável, setor, KPI, categoria…) é da **mesma empresa** ou do **mesmo dono** | `0004` §3 | ✅ |
| **SOQL injection** → SQL injection | Nenhuma SQL montada com texto do usuário: a API (PostgREST) parametriza; o SQL dinâmico interno usa `format('%I')` só com nomes fixos | `0002`, `0004` | revisão |
| **XSS** | React escapa tudo; sem `dangerouslySetInnerHTML`/`eval`; links só `http(s)` (`urlSegura`); imagens só `https`/`data:image` (`urlImagemSegura`); cores só hexadecimal (vão em `style`) | `lib/seguranca.ts`, `0004` §4 | ✅ |
| **Upload de arquivo** | Bucket aceita só PNG/JPEG/WebP até 2 MB; **SVG é convertido em PNG** no navegador (SVG pode ter script); fotos redesenhadas sem EXIF (localização GPS) | `lib/imagem.ts`, `0002` | navegador |
| **CSP Trusted Sites** | CSP estrita no build: só a própria origem e o projeto Supabase; sem script inline | `vite.config.ts` | navegador |
| **Clickjacking** | `frame-ancestors 'none'` e `X-Frame-Options: DENY` | `public/_headers`, `vercel.json` | — |
| **Open redirect** | O link do convite usa `SITE_URL` do servidor (antes vinha do navegador); destinos de e-mail numa lista fechada | `functions/convidar`, `config.toml` | revisão |
| **CSRF** | Não se aplica: a API usa token no cabeçalho `Authorization`, não cookie | — | — |
| **Segredos** (Named Credentials / Protected Custom Settings) | A service role só existe na Edge Function; o app **recusa iniciar** com a chave secreta; `.env` fora do git; token de convite guardado só como **hash SHA-256**, de uso único, invisível até para o admin | `supabaseStore.ts`, `0001`, `0003` | ✅ |
| **Senhas** (Password Policies) | Mínimo de 10 caracteres com maiúsculas, minúsculas e números; troca exige login recente; no modo demonstração, PBKDF2 com 210 mil iterações (antes era texto puro) | `config.toml`, `lib/seguranca.ts`, `localStore.ts` | ✅ |
| **Sessão** (Session Settings) | Token de 1 h com refresh rotativo; o app encerra a sessão após 60 min sem uso; sessão com prazo máximo de 24 h; PKCE nos links de e-mail; conta desativada perde o acesso na hora | `config.toml`, `useInatividade.ts`, `App.tsx` | navegador |
| **Login** | Confirmação de e-mail obrigatória; a mesma mensagem para e-mail inexistente e senha errada; limite de tentativas por IP; MFA (TOTP) habilitado | `config.toml`, `Login.tsx` | — |
| **Validação de entrada** | O banco valida de novo: tamanho de todo texto, e-mail, URL, cor, datas, notas e pesos da matriz | `0004` §4 | ✅ |
| **Mensagens de erro** | O usuário nunca vê SQL, tabela ou coluna; detalhes só no console em desenvolvimento | `lib/seguranca.ts`, `supabaseStore.ts` | ✅ |
| **Setup Audit Trail / Field History** | Tabela `auditoria`: quem mudou o quê (só os campos alterados), só leitura, só para o admin. O **Meu espaço não é auditado** (é privado) | `0004` §5 | ✅ |
| **Licença / limites** | Limites do plano no banco; o selo `exemplo` não burla o limite (tem cota própria); o plano só muda por `trocar_plano()` | `0003`, `0004` | ✅ |
| **Menor privilégio** | `anon` não acessa nada; `EXECUTE` só nas funções usadas pela API | `0004` §7 | ✅ |
| **Componentes vulneráveis** | `npm audit` zerado: `xlsx` (prototype pollution e ReDoS, sem correção no npm) trocado por `write-excel-file`; `react-router` atualizado; `vitest` atualizado | `package.json` | `npm audit` |
| **Modo de teste em produção** | O modo demonstração (sem RLS) não sobe em produção sem `VITE_PERMITIR_DEMO=true` explícito | `store/index.ts` | navegador |

## 2. Falhas encontradas e corrigidas nesta revisão

| # | Gravidade | Falha | Correção |
|---|---|---|---|
| 1 | Alta | Funções `SECURITY DEFINER` executáveis por qualquer um (padrão do Postgres): `criar_categorias_padrao` criava registros para **outro usuário**; `plano_da_empresa` revelava dados de **outra empresa** | `EXECUTE` revogado; só as funções da API liberadas |
| 2 | Alta | IDs de outra empresa aceitos em referências (ex.: responsável de outra empresa numa ação) | Gatilho "mesma empresa/mesmo dono" |
| 3 | Alta | Link do convite montado com endereço vindo do navegador (phishing com e-mail da empresa) | `SITE_URL` no servidor |
| 4 | Alta | Admin podia mudar `empresas.plano` direto (Profissional de graça) | Privilégio por coluna + `trocar_plano()` |
| 5 | Média | `exemplo = true` permitia burlar os limites do Essencial; um admin podia marcar uma pessoa real como exemplo e **apagar a conta dela** | `exemplo` imutável, com cota própria; apagar só contas técnicas `@exemplo.gestor` |
| 6 | Média | Token do convite legível pelo admin e guardado em texto puro | Tabela separada, só o hash, uso único |
| 7 | Média | Upload de SVG (pode conter script) | Conversão para PNG e bucket sem SVG |
| 8 | Média | Cor e link livres (injeção de CSS e `javascript:`) | CHECKs no banco + `urlSegura` |
| 9 | Média | `xlsx` e `react-router` com vulnerabilidades conhecidas | Trocado e atualizado |
| 10 | Média | Senhas em texto puro no `localStorage` (modo demonstração) | PBKDF2 + comparação em tempo constante |
| 11 | Média | Mensagens de erro expunham SQL, tabelas e colunas | `mensagemSegura` |
| 12 | Baixa | Cadastro quebrava com confirmação de e-mail ligada (incentivava desligá-la) | Empresa criada no primeiro login confirmado |
| 13 | Baixa | `anon` e `TRUNCATE` com privilégio padrão | Revogados |
| 14 | Baixa | Sem expiração por inatividade nem trilha de auditoria | `useInatividade` e tabela `auditoria` |
| 15 | Baixa | O `pgcrypto` do Supabase fica no schema `extensions`, e as funções dependiam do `search_path` | Chamadas qualificadas (`extensions.digest`) |

## 3. Riscos que continuam (decisões conscientes)

- **A sessão do Supabase fica no `localStorage`**, então um XSS poderia roubá-la. Isso é mitigado pela CSP estrita e por não haver HTML injetado. Para eliminar o risco, seria preciso SSR com cookie `HttpOnly` (`@supabase/ssr`).
- **A troca de plano ainda é livre para o admin**, por decisão do roteiro ("por enquanto só muda empresas.plano"). Quando a cobrança entrar, revogue o `EXECUTE` de `trocar_plano` e deixe só o webhook do gateway mudar o plano.
- **A logo e as fotos ficam num bucket público.** Quem tiver a URL exata vê a imagem. Para fotos privadas: bucket privado + URLs assinadas.
- **Os dados de exemplo usam contas técnicas em `auth.users`**, sem senha e sem login possível.
- **A auditoria não tem retenção automática.** Defina um prazo (ex.: 1 ano), de acordo com a LGPD.

## 4. Antes de ir para produção

1. No painel do Supabase: aplicar o `config.toml` (`supabase config push`), definir `site_url` e os redirects com o domínio **https** real e ligar **Leaked Password Protection**.
2. Definir os segredos da Edge Function: `supabase secrets set SITE_URL=https://seu-dominio`.
3. Publicar com os cabeçalhos de `public/_headers` (Netlify/Cloudflare) ou `vercel.json` (Vercel).
4. Rodar `supabase test db` no projeto real e o `npm audit` a cada atualização.
5. LGPD: política de privacidade, canal para o titular pedir exclusão e um procedimento para apagar a conta e o Meu espaço de quem sair.
