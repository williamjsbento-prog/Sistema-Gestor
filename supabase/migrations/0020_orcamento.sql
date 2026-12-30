-- Planejamento orçamentário: orçado por conta do plano e por mês, comparado ao realizado (lançamentos de Finanças).
-- Mesmas regras de acesso de Finanças (fin_pode_ler / fin_pode_editar).

create table financeiro_orcamentos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id  uuid references consultoria_clientes(id) on delete cascade,
  escopo      uuid generated always as (coalesce(cliente_id, '00000000-0000-0000-0000-000000000000')) stored,
  ano         int not null check (ano between 2000 and 2100),
  nome        text not null check (length(trim(nome)) between 1 and 120),
  status      text not null default 'rascunho' check (status in ('rascunho','aprovado')),
  limite_pct  numeric(5,1) not null default 10 check (limite_pct between 0 and 100),
  observacao  text check (length(observacao) <= 4000),
  aprovado_em timestamptz,
  criado_por  uuid default auth.uid() references usuarios(id) on delete set null,
  criado_em   timestamptz not null default now()
);
create unique index financeiro_orcamentos_nome on financeiro_orcamentos (empresa_id, escopo, ano, lower(nome));

-- Uma linha por conta: valores[0..11] = Jan..Dez, sempre positivos (entrada para receitas, saída para despesas).
create table financeiro_orcamento_valores (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id   uuid references consultoria_clientes(id) on delete cascade,
  orcamento_id uuid not null references financeiro_orcamentos(id) on delete cascade,
  categoria_id uuid not null references financeiro_categorias(id) on delete cascade,
  valores      jsonb not null default '[0,0,0,0,0,0,0,0,0,0,0,0]'
               check (jsonb_typeof(valores) = 'array' and jsonb_array_length(valores) = 12 and length(valores::text) <= 400),
  atualizado_em timestamptz not null default now()
);
create unique index financeiro_orcamento_valores_conta on financeiro_orcamento_valores (orcamento_id, categoria_id);

do $$
declare t text;
begin
  foreach t in array array['financeiro_orcamentos','financeiro_orcamento_valores'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('create policy fin_select on %I for select using (fin_pode_ler(empresa_id, cliente_id))', t);
    execute format('create policy fin_insert on %I for insert with check (fin_pode_editar(empresa_id, cliente_id))', t);
    execute format('create policy fin_update on %I for update using (fin_pode_editar(empresa_id, cliente_id)) with check (fin_pode_editar(empresa_id, cliente_id))', t);
    execute format('create policy fin_delete on %I for delete using (fin_pode_editar(empresa_id, cliente_id))', t);
  end loop;
end $$;

grant insert (id, cliente_id, ano, nome, status, limite_pct, observacao) on financeiro_orcamentos to authenticated;
grant update (nome, status, limite_pct, observacao, aprovado_em) on financeiro_orcamentos to authenticated;
grant insert (id, cliente_id, orcamento_id, categoria_id, valores) on financeiro_orcamento_valores to authenticated;
grant update (valores, atualizado_em) on financeiro_orcamento_valores to authenticated;

create trigger ref_financeiro_orcamentos before insert or update on financeiro_orcamentos for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes');
create trigger ref_financeiro_orcamento_valores before insert or update on financeiro_orcamento_valores for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes', 'orcamento_id:financeiro_orcamentos', 'categoria_id:financeiro_categorias');
-- a conta precisa ser do mesmo cliente (ou da própria empresa)
create trigger fin_mesmo_escopo before insert or update of categoria_id, cliente_id on financeiro_orcamento_valores
  for each row execute function trg_fin_mesmo_escopo();

-- O orçamento precisa ser do mesmo cliente, e um orçamento aprovado não aceita mudança nos valores.
create or replace function trg_orcamento_valores() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_cliente uuid; v_status text;
begin
  select cliente_id, status into v_cliente, v_status from financeiro_orcamentos where id = new.orcamento_id;
  if v_cliente is distinct from new.cliente_id then
    raise exception 'REFERENCIA_INVALIDA' using errcode = 'P0001';
  end if;
  if v_status = 'aprovado' then
    raise exception 'ORCAMENTO_APROVADO' using errcode = 'P0001', hint = 'Reabra o orçamento para alterar os valores.';
  end if;
  if exists (select 1 from jsonb_array_elements(new.valores) e
             where case when jsonb_typeof(e) = 'number' then (e)::text::numeric < 0 or (e)::text::numeric >= 1e12 else true end) then
    raise exception 'VALOR_INVALIDO' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger orcamento_valores before insert or update on financeiro_orcamento_valores
  for each row execute function trg_orcamento_valores();
revoke execute on function trg_orcamento_valores() from public, anon, authenticated;

create trigger auditoria after insert or update or delete on financeiro_orcamentos for each row execute function trg_auditoria();
