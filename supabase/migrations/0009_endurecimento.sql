-- =====================================================================
-- 0009 — Ajustes apontados pelo Security Advisor do Supabase
--  * Funções de gatilho criadas em 0006–0008 herdaram EXECUTE para anon e
--    authenticated (privilégio padrão do Supabase). Gatilho não precisa de
--    EXECUTE para disparar, então tiramos de todos.
--  * search_path fixo nas funções que ainda não tinham.
-- =====================================================================
revoke execute on function
  trg_codigo_padrao(), trg_login_padrao(), trg_setores_arvore(), trg_ferramentas_autor(),
  trg_documentos_carimbo(), trg_documentos_primeira_versao(), trg_versoes_carimbo()
from public, anon, authenticated;

alter function criterios_validos(jsonb, numeric, numeric) set search_path = public;
alter function slug(text, int)                         set search_path = public;
alter function limite_plano(text)                      set search_path = public;
alter function trg_nota_atualizada()                   set search_path = public;
alter function trg_acoes_conclusao()                   set search_path = public;
