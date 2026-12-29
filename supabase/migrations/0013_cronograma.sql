-- =====================================================================
-- 0013 — Cronograma (estilo ProjectLibre) para projetos e planos
--  * Tarefa-mãe e subtarefas: acoes.pai_id (mesma iniciativa, sem ciclo, até 6 níveis)
--  * Duração em dias úteis e marcos (duração 0)
--  * Antecessoras: acao_dependencias (TI, II, TT, IT + defasagem em dias úteis)
--  O reajuste automático de datas é calculado no app (src/domain/cronograma.ts)
--  e gravado nas próprias ações — as regras de acesso continuam as de acoes.
-- =====================================================================
alter table acoes add column pai_id uuid references acoes(id) on delete cascade;
alter table acoes add column duracao_dias int check (duracao_dias between 0 and 3650);
alter table acoes add column marco boolean not null default false;
alter table acoes add constraint acoes_pai_diferente check (pai_id is null or pai_id <> id);
create index on acoes (iniciativa_id, pai_id);

-- A mãe precisa ser da mesma iniciativa; sem ciclos; no máximo 6 níveis.
create or replace function trg_acoes_arvore() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_atual uuid := new.pai_id; v_nivel int := 1; v_ini uuid;
begin
  if new.pai_id is null then return new; end if;
  select iniciativa_id into v_ini from acoes where id = new.pai_id;
  if v_ini is distinct from new.iniciativa_id then
    raise exception 'A tarefa-mãe precisa ser do mesmo projeto.' using errcode = '23514';
  end if;
  while v_atual is not null loop
    if v_atual = new.id then raise exception 'Uma tarefa não pode ficar dentro dela mesma.' using errcode = '23514'; end if;
    v_nivel := v_nivel + 1;
    if v_nivel > 6 then raise exception 'Use no máximo 6 níveis de tarefas.' using errcode = '23514'; end if;
    select pai_id into v_atual from acoes where id = v_atual;
  end loop;
  return new;
end $$;
create trigger acoes_arvore before insert or update of pai_id, iniciativa_id on acoes
  for each row execute function trg_acoes_arvore();
revoke execute on function trg_acoes_arvore() from public, anon, authenticated;

create table acao_dependencias (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  acao_id         uuid not null references acoes(id) on delete cascade,   -- sucessora
  antecessora_id  uuid not null references acoes(id) on delete cascade,
  tipo            text not null default 'TI' check (tipo in ('TI','II','TT','IT')),
  defasagem_dias  int not null default 0 check (defasagem_dias between -365 and 365),
  unique (acao_id, antecessora_id),
  check (acao_id <> antecessora_id)
);
create index on acao_dependencias (empresa_id);
create index on acao_dependencias (antecessora_id);

-- Mesma iniciativa e sem ciclo (A depende de B que depende de A).
create or replace function trg_dependencias_validas() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_a uuid; v_b uuid; v_ciclo boolean;
begin
  select iniciativa_id into v_a from acoes where id = new.acao_id;
  select iniciativa_id into v_b from acoes where id = new.antecessora_id;
  if v_a is null or v_a is distinct from v_b then
    raise exception 'A antecessora precisa ser do mesmo projeto.' using errcode = '23514';
  end if;
  with recursive cadeia as (
    select antecessora_id as id, 0 as prof from acao_dependencias where acao_id = new.antecessora_id
    union all
    select d.antecessora_id, c.prof + 1 from acao_dependencias d join cadeia c on d.acao_id = c.id where c.prof < 500
  ) select exists (select 1 from cadeia where id = new.acao_id) into v_ciclo;
  if v_ciclo then raise exception 'Essa ligação cria um ciclo entre as tarefas.' using errcode = '23514'; end if;
  return new;
end $$;
create trigger dependencias_validas before insert or update on acao_dependencias
  for each row execute function trg_dependencias_validas();
revoke execute on function trg_dependencias_validas() from public, anon, authenticated;

alter table acao_dependencias enable row level security;
alter table acao_dependencias force row level security;
create policy dep_select on acao_dependencias for select using (empresa_id = current_empresa_id());
create policy dep_insert on acao_dependencias for insert
  with check (empresa_id = current_empresa_id()
              and pode_editar_iniciativa((select iniciativa_id from acoes where id = acao_id)));
create policy dep_update on acao_dependencias for update
  using (empresa_id = current_empresa_id() and pode_editar_iniciativa((select iniciativa_id from acoes where id = acao_id)))
  with check (empresa_id = current_empresa_id());
create policy dep_delete on acao_dependencias for delete
  using (empresa_id = current_empresa_id() and pode_editar_iniciativa((select iniciativa_id from acoes where id = acao_id)));

create trigger ref_acao_dependencias before insert or update on acao_dependencias for each row
  execute function trg_referencias_mesmo_dono('acao_id:acoes', 'antecessora_id:acoes');
create trigger ref_acoes_pai before insert or update of pai_id on acoes for each row
  execute function trg_referencias_mesmo_dono('pai_id:acoes');
create trigger auditoria after insert or update or delete on acao_dependencias
  for each row execute function trg_auditoria();

revoke all on acao_dependencias from anon, authenticated;
grant select, delete on acao_dependencias to authenticated;
grant insert (id, acao_id, antecessora_id, tipo, defasagem_dias) on acao_dependencias to authenticated;
grant update (tipo, defasagem_dias) on acao_dependencias to authenticated;
grant all on acao_dependencias to service_role;
grant update (pai_id, duracao_dias, marco) on acoes to authenticated;

-- Membro que só executa a tarefa não muda a estrutura do cronograma.
create or replace function trg_acoes_membro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_perfil() = 'membro' and not pode_editar_iniciativa(old.iniciativa_id) then
    if new.iniciativa_id is distinct from old.iniciativa_id
       or new.responsavel_id is distinct from old.responsavel_id
       or new.apoio_id is distinct from old.apoio_id
       or new.pai_id is distinct from old.pai_id
       or new.marco is distinct from old.marco then
      raise exception 'Membro não pode mudar responsável, tarefa-mãe ou projeto da ação.';
    end if;
  end if;
  return new;
end $$;
