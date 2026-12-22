# Gestor

SaaS de gestão estratégica: Estratégia → Objetivos → KPIs → Planos de Ação e Projetos → Ações, com o "Meu espaço" pessoal de cada usuário.

**Stack:** React 18 + TypeScript + Vite + Tailwind CSS · Lucide · Recharts · write-excel-file · Supabase (Auth, Postgres com RLS, Storage).

## Como rodar

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes das regras calculadas e das permissões
npm run build
```

Sem `.env`, o app roda em **modo demonstração**: os dados ficam no `localStorage` e o login é simulado. Para usar o Supabase:

1. Crie um projeto no Supabase e rode, em ordem, as migrations de `supabase/migrations/` (0001 a 0008) e aplique o `supabase/config.toml` (política de senha, sessão, limites).
2. Publique as Edge Functions `entrar` (com `--no-verify-jwt`) e `convidar`, e defina `supabase secrets set SITE_URL=https://seu-dominio`.
3. Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Rode os testes de banco: `supabase test db` (RLS, funções e segurança, em `supabase/tests/`).

Em produção o app **não sobe** sem Supabase configurado (o modo demonstração não tem RLS). Para publicar só uma demonstração, defina `VITE_PERMITIR_DEMO=true`.

**Publicar:** passo a passo em [PUBLICAR.md](PUBLICAR.md).

**Segurança:** veja [SEGURANCA.md](SEGURANCA.md) (revisão baseada nas práticas do Salesforce, com as falhas corrigidas e os riscos que continuam).

## Estrutura

```
supabase/
  migrations/
    0001_schema.sql      todas as tabelas do PROMPT 0 (empresa_id / usuario_id com valor padrão)
    0002_rls.sql         RLS por empresa, por perfil e por setor; Meu espaço só do dono; Storage
    0003_funcoes.sql     criar_empresa, aceitar_convite, limites do Essencial, gatilhos das ações,
                         despesas recorrentes, dados de exemplo
    0004_seguranca.sql   privilégios por tabela e coluna, referências da mesma empresa, validações,
                         auditoria, trocar_plano, criar_convite, menor privilégio
  config.toml            política de senha, sessão, MFA, limites de tentativas, bucket
  functions/convidar/    Edge Function que envia o convite por e-mail
  tests/                 testes pgTAP: RLS (7), funções de negócio (8) e segurança (21)
src/
  types/db.ts            tipos de todas as tabelas
  domain/
    calc.ts              REGRAS CALCULADAS: funções puras, testadas (calc.test.ts)
    permissions.ts       níveis de acesso (espelho da RLS), usados para esconder botões
    planos.ts            planos Essencial/Profissional, limites e recursos travados
    padroes.ts           perspectivas, categorias financeiras e cores padrão
  store/                 camada `store`: supabaseStore e localStore com as mesmas funções
  auth/AuthProvider.tsx  sessão, usuário logado e empresa
  hooks/                 useTabela (lê e recarrega sozinho), filtros salvos, excluir com "Desfazer"
  components/
    ui/                  botões, cartões, farol, selos, abas, modal, "?", cadeado, edição na linha,
                         avisos "Salvo" e "Desfazer"
    layout/              barra lateral, menu inferior no celular, busca global (Ctrl+K)
  lib/seguranca.ts       política de senha, URLs seguras, mensagens de erro sem detalhes técnicos
  lib/imagem.ts          toda imagem enviada é redesenhada em PNG (SVG sem script, foto sem EXIF)
  seed/exemplo.ts        "Empresa Exemplo Ltda.": setores, usuários, objetivos, KPIs, planos e projetos
  pages/                 uma pasta por área do produto
```

**Regras de ouro do código**
- Nenhum número calculado é digitado ou guardado: tudo sai de `domain/calc.ts`.
- A permissão é garantida no banco (RLS e gatilhos); `domain/permissions.ts` só esconde o que o perfil não pode usar.
- Toda leitura e escrita passa por `store`. As telas nunca falam direto com o Supabase.
- Erros de limite do banco (`LIMITE_PLANO:…`) viram a frase "Disponível no Profissional" em `planos.ts`.
- Nenhum erro técnico chega à tela: tudo passa por `mensagemSegura` (`lib/seguranca.ts`).
- Funções `SECURITY DEFINER` novas: `search_path` fixo, checagem de perfil e `grant execute` explícito só se a API precisar.

## Situação por etapa

| Etapa | Situação |
|---|---|
| 0 · Base | ✅ Esquema completo, RLS, regras calculadas, permissões, limites, store, layout, busca Ctrl+K |
| 1 · Login, configurações, usuários e logo | ✅ Login, criar conta, esqueci a senha, convite, as 5 abas de Configurações, Meu perfil, dados de exemplo |
| 2 · Estratégia | 🟡 Assistente de primeiros passos ✅; Identidade e Mapa só para leitura; falta editar, as setas e o painel lateral |
| 3 · KPIs | 🟡 Lista com farol e filtros ✅; falta o formulário, as abas da ficha e o gráfico |
| 4 · Planos e Ações | 🟡 Lista com todos os cálculos e filtros ✅; falta o formulário, a tabela de ações, o Kanban e a análise de atrasos |
| 5 · Projetos e Matriz | 🟡 Lista com quadrante ✅; falta o cadastro em 2 passos e a vista Portfólio |
| 6 · Meu espaço | 🟡 Meu trabalho ✅ (agrupado por prazo, concluir com um clique); falta Finanças, Notas e Carreira |
| 7 · Painel e exportação | ⬜ Só a estrutura |

Os itens que faltam aparecem em cada tela num quadro "A construir na Etapa N".
