# Como publicar o Gestor (modo teste)

Caminho recomendado: **GitHub → Supabase (banco e login) → Vercel (site)**.
Tempo estimado: 1 a 2 horas na primeira vez.

## 1. Subir o código no GitHub

1. Descompacte o zip numa pasta.
2. No GitHub, abra o repositório (ex.: `Sistemaadm`) › **Add file › Upload files**.
3. Arraste **o conteúdo** da pasta (não a pasta em si) e clique em **Commit changes**.
   O arquivo `.env` NÃO vai junto (de propósito): chaves nunca ficam no GitHub.

## 2. Criar o banco no Supabase

1. Em https://supabase.com crie um projeto. **Região: South America (São Paulo)**.
   Guarde a senha do banco num gerenciador de senhas.
2. Aplique as migrações **em ordem**, no **SQL Editor** (cole e rode um arquivo por vez):
   `0001_schema.sql`, `0002_rls.sql`, `0003_funcoes.sql`, `0004_seguranca.sql`,
   `0005_projetos_mapa.sql`, `0006_login_empresa.sql`, `0007_ferramentas_qualidade.sql`,
   `0008_setores_documentos.sql`, `0009_endurecimento.sql`, `0010_privilegios_tabela.sql`, `0011_login_por_nome.sql`, `0012_nao_conformidades.sql`, `0013_cronograma.sql`, `0014_kaizen_colaborativo.sql` (todos em `supabase/migrations/`).
   Com a CLI do Supabase é um comando só: `supabase link` e depois `supabase db push`.
3. **Authentication › URL Configuration**: em *Site URL* coloque o endereço do site
   (ex.: `https://gestor-teste.vercel.app`) e em *Redirect URLs* `https://gestor-teste.vercel.app/**`.
4. **Authentication › Policies/Settings**: senha mínima **10** caracteres, com letras maiúsculas,
   minúsculas e números (igual ao `supabase/config.toml`).
5. **Authentication › Emails › SMTP**: configure um envio próprio (Resend ou Brevo).
   Sem isso, o Supabase só envia poucos e-mails por hora e convites podem não chegar.

## 3. Publicar as funções (login por usuário e convites)

Com a CLI do Supabase instalada (https://supabase.com/docs/guides/cli):

```bash
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase functions deploy entrar --no-verify-jwt
supabase functions deploy convidar
supabase secrets set SITE_URL=https://gestor-teste.vercel.app
```

`entrar` é pública (é ela que faz o login por empresa + usuário, com limite de tentativas).
`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` o Supabase já fornece às funções.

## 4. Publicar o site na Vercel

1. Em https://vercel.com › **Add New › Project** › importe o repositório do GitHub.
2. Framework: **Vite** (detecta sozinho). Build: `npm run build`. Pasta: `dist`.
3. Em **Environment Variables** adicione (Supabase › Project Settings › API):
   - `VITE_SUPABASE_URL` = URL do projeto
   - `VITE_SUPABASE_ANON_KEY` = chave **anon/public** (NUNCA a `service_role`)
4. **Deploy**. O `vercel.json` já cuida das rotas e dos cabeçalhos de segurança.
5. Domínio próprio (opcional): Vercel › Settings › Domains (ex.: `app.seudominio.com.br`).
   Depois atualize o *Site URL* do passo 2.3 e o `SITE_URL` do passo 3.

Obs.: o plano grátis da Vercel é para uso não comercial. Quando começar a cobrar,
passe para o plano Pro ou use o Cloudflare Pages.

## 5. Conferir antes de chamar o cliente

- [ ] Cadastrar uma empresa de teste, sair e entrar com **empresa + usuário + senha**.
- [ ] Convidar um usuário e confirmar que o e-mail chegou (caixa de entrada, não spam).
- [ ] Criar outra empresa e confirmar que uma **não vê** os dados da outra.
- [ ] Anexar um PDF num documento e abri-lo.
- [ ] Supabase › Database › Backups: confirmar que há cópia de segurança
      (no plano gratuito não há backup diário e o projeto pausa sem uso; para dados de cliente use o Pro).

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Tela branca ao abrir | Variáveis `VITE_SUPABASE_*` faltando na Vercel (refaça o deploy depois de incluir) |
| "Empresa, usuário ou senha incorretos" com dados certos | Função `entrar` não publicada ou sem `--no-verify-jwt` |
| Convite não chega | SMTP próprio não configurado (passo 2.5) |
| Link do e-mail abre página errada | *Site URL* / *Redirect URLs* do Supabase |
