-- =====================================================================
-- 0010 — Privilégios de tabela explícitos
--  Projetos Supabase criados a partir do fim de 2026 não concedem mais ALL nas
--  tabelas do schema public para anon/authenticated. As migrations 0001–0004
--  contavam com esse padrão e só RETIRAVAM privilégios. Aqui concedemos de forma
--  explícita o mesmo conjunto que o sistema sempre teve (idempotente: em projetos
--  antigos não muda nada). A RLS continua decidindo QUAIS linhas cada um vê.
--  UPDATE segue por coluna (0004–0008); anon continua sem nada.
-- =====================================================================

-- Tabelas de negócio e do "Meu espaço": ler, criar e apagar (UPDATE só nas colunas liberadas).
grant select, insert, delete on
  setores, identidade, valores, perspectivas, objetivos, relacoes_objetivos,
  kpis, kpi_lancamentos, kpi_analises, iniciativas, iniciativa_kpis, matriz, acoes,
  fin_categorias, fin_lancamentos, fin_metas, notas,
  carreira, carreira_marcos, carreira_competencias, carreira_metas
to authenticated;

-- empresas e usuarios: só leitura (+ UPDATE por coluna); entram por criar_empresa/aceitar_convite.
grant select on empresas, usuarios to authenticated;

-- convites: o admin lista e cancela; criação só por criar_convite().
grant select, delete on convites to authenticated;

-- Já explícitos nas migrations anteriores (repetidos por clareza):
grant select on auditoria to authenticated;
grant select, insert, delete on iniciativa_objetivos, ferramentas to authenticated;
grant select on documentos, documento_versoes, documento_aprovacoes, documento_leituras to authenticated;
grant delete on documentos to authenticated;

-- Funções do servidor (Edge Functions) usam a service_role.
grant all on all tables in schema public to service_role;

-- convite_tokens e tentativas_login: nenhum acesso pela API (de propósito).
revoke all on convite_tokens, tentativas_login from anon, authenticated;
