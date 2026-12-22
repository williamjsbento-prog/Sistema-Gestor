-- =====================================================================
-- 0005 — Módulo de Projetos e Construtor do Mapa Estratégico
--  * Projetos ganham datas planejadas, resultado esperado e arquivamento.
--  * Um projeto pode contribuir com VÁRIOS objetivos do mapa (antes: só um).
-- Mesmos controles de 0004: RLS forçada, referências na mesma empresa,
-- auditoria, limites de tamanho e menor privilégio.
-- =====================================================================

-- ---------- 1. Novos campos de iniciativas ----------
alter table iniciativas
  add column inicio             date,
  add column fim                date,
  add column resultado_esperado text,
  add column arquivado          boolean not null default false;

alter table iniciativas
  add constraint iniciativas_datas                     check (fim is null or inicio is null or fim >= inicio),
  add constraint iniciativas_resultado_esperado_tamanho check (char_length(resultado_esperado) <= 10000);

-- 0004 deu UPDATE por coluna: as colunas novas precisam do próprio GRANT.
grant update (inicio, fim, resultado_esperado, arquivado) on iniciativas to authenticated;

-- ---------- 2. Projeto ↔ Objetivo estratégico (N:N) ----------
create table iniciativa_objetivos (
  empresa_id    uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  iniciativa_id uuid not null references iniciativas(id) on delete cascade,
  objetivo_id   uuid not null references objetivos(id) on delete cascade,
  primary key (iniciativa_id, objetivo_id)
);
create index on iniciativa_objetivos (objetivo_id);

-- Leva o vínculo antigo (coluna única) para a tabela nova e remove a coluna.
insert into iniciativa_objetivos (empresa_id, iniciativa_id, objetivo_id)
  select empresa_id, id, objetivo_id from iniciativas where objetivo_id is not null;

drop trigger ref_iniciativas on iniciativas;
alter table iniciativas drop column objetivo_id;
create trigger ref_iniciativas before insert or update on iniciativas for each row
  execute function trg_referencias_mesmo_dono('responsavel_id:usuarios', 'apoio_id:usuarios', 'setor_id:setores');

-- RLS: todos da empresa leem; liga/desliga quem pode editar o projeto.
alter table iniciativa_objetivos enable row level security;
alter table iniciativa_objetivos force row level security;
create policy iniobj_select on iniciativa_objetivos for select using (empresa_id = current_empresa_id());
create policy iniobj_insert on iniciativa_objetivos for insert
  with check (empresa_id = current_empresa_id() and pode_editar_iniciativa(iniciativa_id));
create policy iniobj_delete on iniciativa_objetivos for delete
  using (empresa_id = current_empresa_id() and pode_editar_iniciativa(iniciativa_id));

-- IDOR: projeto e objetivo têm de ser da mesma empresa de quem grava.
create trigger ref_iniciativa_objetivos before insert or update on iniciativa_objetivos for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas', 'objetivo_id:objetivos');

create trigger auditoria after insert or update or delete on iniciativa_objetivos
  for each row execute function trg_auditoria();

-- Menor privilégio: o vínculo só é criado ou apagado (nunca alterado).
revoke all on iniciativa_objetivos from anon, authenticated;
grant select, insert, delete on iniciativa_objetivos to authenticated;
