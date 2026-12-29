-- =====================================================================
-- 0014 — Estúdio Kaizen colaborativo
--  * Pastas para organizar as análises por tema (ex.: "Fragilidade no Atendimento")
--  * Novas ferramentas: Canvas da dor, Quadro livre (estilo Miro) e Reunião (ata + ações)
--  * Sessão compartilhada: com a sessão aberta, qualquer pessoa da empresa (menos leitor)
--    edita o conteúdo junto, em tempo real. Título, pasta, setor e a própria sessão
--    continuam com o dono (quem criou ou quem cuida do setor).
--  * ia_usos: registro do uso da IA por empresa (limite mensal), gravado só pela Edge Function.
-- =====================================================================

create table kaizen_pastas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  nome        text not null check (char_length(btrim(nome)) between 1 and 120),
  descricao   text check (char_length(descricao) <= 1000),
  cor         text not null default '#3B5BDB' check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  setor_id    uuid references setores(id) on delete set null,
  criado_por  uuid references usuarios(id) on delete set null,
  criado_em   timestamptz not null default now(),
  exemplo     boolean not null default false
);
create index on kaizen_pastas (empresa_id);

create or replace function trg_pastas_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.criado_por := auth.uid(); end if;
  else
    new.criado_por := old.criado_por;
  end if;
  return new;
end $$;
create trigger pastas_autor before insert or update on kaizen_pastas
  for each row execute function trg_pastas_autor();
revoke execute on function trg_pastas_autor() from public, anon, authenticated;

alter table kaizen_pastas enable row level security;
alter table kaizen_pastas force row level security;
create policy pasta_select on kaizen_pastas for select using (empresa_id = current_empresa_id());
create policy pasta_insert on kaizen_pastas for insert
  with check (empresa_id = current_empresa_id() and current_perfil() <> 'leitor');
create policy pasta_update on kaizen_pastas for update
  using (empresa_id = current_empresa_id() and current_perfil() <> 'leitor'
         and (criado_por = auth.uid() or is_admin() or coalesce(pode_editar_setor(setor_id), false)))
  with check (empresa_id = current_empresa_id());
create policy pasta_delete on kaizen_pastas for delete
  using (empresa_id = current_empresa_id() and current_perfil() <> 'leitor'
         and (criado_por = auth.uid() or is_admin() or coalesce(pode_editar_setor(setor_id), false)));

create trigger ref_kaizen_pastas before insert or update on kaizen_pastas for each row
  execute function trg_referencias_mesmo_dono('setor_id:setores');
create trigger auditoria after insert or update or delete on kaizen_pastas
  for each row execute function trg_auditoria();

revoke all on kaizen_pastas from anon, authenticated;
grant select, delete on kaizen_pastas to authenticated;
grant insert (id, nome, descricao, cor, setor_id) on kaizen_pastas to authenticated;
grant update (nome, descricao, cor, setor_id) on kaizen_pastas to authenticated;
grant all on kaizen_pastas to service_role;

-- ---------- ferramentas: pasta, sessão e novos tipos ----------
alter table ferramentas add column pasta_id uuid references kaizen_pastas(id) on delete set null;
alter table ferramentas add column sessao_aberta boolean not null default false;
create index on ferramentas (pasta_id);
alter table ferramentas drop constraint if exists ferramentas_tipo_check;
alter table ferramentas add constraint ferramentas_tipo_check
  check (tipo in ('ishikawa', 'cinco_porques', 'processo', 'canvas_dor', 'quadro', 'reuniao'));

create trigger ref_ferramentas_pasta before insert or update of pasta_id on ferramentas for each row
  execute function trg_referencias_mesmo_dono('pasta_id:kaizen_pastas');

-- Quem entra pela sessão compartilhada só mexe no conteúdo (dados).
create or replace function trg_ferramentas_autor() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_dono boolean;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.criado_por := auth.uid(); end if;
    new.sessao_aberta := false;
  else
    new.criado_por := old.criado_por;
    new.tipo := old.tipo;
    -- pg_trigger_depth() > 1: ajuste em cascata (ex.: pasta apagada → pasta_id nulo).
    v_dono := auth.uid() is null or pg_trigger_depth() > 1 or old.criado_por = auth.uid()
              or coalesce(is_admin(), false) or coalesce(pode_editar_setor(old.setor_id), false);
    if not v_dono and (new.titulo, new.descricao, new.setor_id, new.responsavel_id, new.kpi_id,
                       new.iniciativa_id, new.pasta_id, new.sessao_aberta)
                      is distinct from
                      (old.titulo, old.descricao, old.setor_id, old.responsavel_id, old.kpi_id,
                       old.iniciativa_id, old.pasta_id, old.sessao_aberta) then
      raise exception 'Na sessão compartilhada você edita o conteúdo; título, pasta e a sessão ficam com o dono da análise.'
        using errcode = '42501';
    end if;
  end if;
  new.atualizado_em := now();
  return new;
end $$;
revoke execute on function trg_ferramentas_autor() from public, anon, authenticated;

drop policy ferr_update on ferramentas;
create policy ferr_update on ferramentas for update
  using (empresa_id = current_empresa_id() and current_perfil() <> 'leitor'
         and (criado_por = auth.uid() or coalesce(pode_editar_setor(setor_id), false) or sessao_aberta))
  with check (empresa_id = current_empresa_id() and current_perfil() <> 'leitor');

grant update (pasta_id, sessao_aberta) on ferramentas to authenticated;

-- ---------- Uso da IA (gravado só pela Edge Function com a service_role) ----------
create table ia_usos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  usuario_id  uuid references usuarios(id) on delete set null,
  funcao      text not null check (char_length(funcao) <= 40),
  modelo      text check (char_length(modelo) <= 80),
  criado_em   timestamptz not null default now()
);
create index on ia_usos (empresa_id, criado_em);
alter table ia_usos enable row level security;
alter table ia_usos force row level security;
create policy ia_usos_admin on ia_usos for select using (empresa_id = current_empresa_id() and is_admin());
revoke all on ia_usos from anon, authenticated;
grant select on ia_usos to authenticated;
grant all on ia_usos to service_role;

-- ---------- Tempo real (só no Supabase; no Postgres puro não existe) ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ferramentas') then
    alter publication supabase_realtime add table ferramentas;
  end if;
  if to_regclass('realtime.messages') is not null then
    -- Canal privado "kaizen:<id>" (quem está na sessão): só gente da mesma empresa da análise.
    execute $p$
      create policy kaizen_canal_ler on realtime.messages for select to authenticated
      using (realtime.topic() like 'kaizen:%' and exists (
        select 1 from public.ferramentas f
         where f.id::text = substr(realtime.topic(), 8) and f.empresa_id = public.current_empresa_id()))
    $p$;
    execute $p$
      create policy kaizen_canal_enviar on realtime.messages for insert to authenticated
      with check (realtime.topic() like 'kaizen:%' and exists (
        select 1 from public.ferramentas f
         where f.id::text = substr(realtime.topic(), 8) and f.empresa_id = public.current_empresa_id()))
    $p$;
  end if;
end $$;
