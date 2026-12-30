-- Acesso por módulo, por pessoa. Sem linha = módulo liberado (vale o perfil). Com linha = só o Administrador
-- e as pessoas listadas veem o módulo. Finanças (e o RH, depois) também conferem isto no banco.

create table modulos_restritos (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  modulo        text not null check (modulo in ('painel','estrategia','kpis','planos','projetos','documentos','nao_conformidades',
                  'kaizen','acoes','organograma','financas','consultoria','rh')),
  usuarios      uuid[] not null default '{}' check (cardinality(usuarios) <= 500),
  atualizado_em timestamptz not null default now()
);
create unique index modulos_restritos_modulo on modulos_restritos (empresa_id, modulo);

alter table modulos_restritos enable row level security;
alter table modulos_restritos force row level security;
revoke all on modulos_restritos from anon, authenticated;
grant select, delete on modulos_restritos to authenticated;
grant insert (id, modulo, usuarios) on modulos_restritos to authenticated;
grant update (usuarios, atualizado_em) on modulos_restritos to authenticated;
grant all on modulos_restritos to service_role;
create policy mr_select on modulos_restritos for select using (empresa_id = current_empresa_id());
create policy mr_insert on modulos_restritos for insert with check (empresa_id = current_empresa_id() and is_admin());
create policy mr_update on modulos_restritos for update using (empresa_id = current_empresa_id() and is_admin())
  with check (empresa_id = current_empresa_id() and is_admin());
create policy mr_delete on modulos_restritos for delete using (empresa_id = current_empresa_id() and is_admin());

-- só pessoas da própria empresa podem ser liberadas
create or replace function trg_modulos_restritos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from unnest(new.usuarios) u where not exists (select 1 from usuarios x where x.id = u and x.empresa_id = new.empresa_id)) then
    raise exception 'REFERENCIA_INVALIDA' using errcode = 'P0001';
  end if;
  new.usuarios := array(select distinct unnest(new.usuarios));
  return new;
end $$;
create trigger modulos_restritos_valida before insert or update on modulos_restritos for each row execute function trg_modulos_restritos();
revoke execute on function trg_modulos_restritos() from public, anon, authenticated;
create trigger auditoria after insert or update or delete on modulos_restritos for each row execute function trg_auditoria();

-- A pessoa logada pode usar o módulo na própria empresa?
create or replace function tem_modulo(p_modulo text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin()
    or not exists (select 1 from modulos_restritos where empresa_id = current_empresa_id() and modulo = p_modulo)
    or exists (select 1 from modulos_restritos where empresa_id = current_empresa_id() and modulo = p_modulo and auth.uid() = any(usuarios))
$$;
revoke execute on function tem_modulo(text) from public, anon;
grant execute on function tem_modulo(text) to authenticated;

-- Finanças passa a respeitar a restrição do módulo (na S.I. e no cliente que lê a análise).
create or replace function fin_pode_ler(p_empresa uuid, p_cliente uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select tem_modulo('financas') and case
    when p_cliente is null then p_empresa = current_empresa_id() and current_perfil() in ('admin','gestor')
    else (p_empresa = current_empresa_id() and pode_editar_consultoria(p_cliente))
      or (cliente_ve_consultoria(p_cliente) and current_perfil() in ('admin','gestor'))
  end
$$;
create or replace function fin_pode_editar(p_empresa uuid, p_cliente uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select tem_modulo('financas') and p_empresa = current_empresa_id() and case
    when p_cliente is null then current_perfil() in ('admin','gestor')
    else pode_editar_consultoria(p_cliente)
  end
$$;
