-- =====================================================================
-- 0019 — Finanças (Fase 1): importação CSV/XLSX, DRE, fluxo de caixa,
--  contas a pagar/receber e clientes.
--  Escopo dos dados:
--   • cliente_id nulo  → finanças da própria empresa (Administrador e Gestor).
--   • cliente_id = cliente da carteira da S.I. → a S.I. importa e analisa
--     (Administrador, consultor e apoio do cliente). Com o vínculo ativo, o
--     Administrador e os Gestores do cliente leem esses dados (só leitura).
--  LGPD: "pessoa" é opcional; a tela oferece guardar só um código anônimo.
-- =====================================================================
create or replace function fin_pode_ler(p_empresa uuid, p_cliente uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_cliente is null then p_empresa = current_empresa_id() and current_perfil() in ('admin','gestor')
    else (p_empresa = current_empresa_id() and pode_editar_consultoria(p_cliente))
      or (cliente_ve_consultoria(p_cliente) and current_perfil() in ('admin','gestor'))
  end
$$;
create or replace function fin_pode_editar(p_empresa uuid, p_cliente uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_empresa = current_empresa_id() and case
    when p_cliente is null then current_perfil() in ('admin','gestor')
    else pode_editar_consultoria(p_cliente)
  end
$$;

-- Plano de contas: cada categoria cai num grupo da DRE (ou fica fora do resultado).
create table financeiro_categorias (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id  uuid references consultoria_clientes(id) on delete cascade,
  escopo      uuid generated always as (coalesce(cliente_id, '00000000-0000-0000-0000-000000000000')) stored,
  nome        text not null check (length(trim(nome)) between 1 and 120),
  grupo       text not null check (grupo in ('receita_bruta','deducoes','custos','pessoal','administrativas','comerciais',
                'receitas_financeiras','despesas_financeiras','outras_receitas','impostos_lucro',
                'investimentos','emprestimos','retiradas','transferencias')),
  criado_em   timestamptz not null default now()
);
create unique index financeiro_categorias_nome on financeiro_categorias (empresa_id, escopo, lower(nome));

create table financeiro_importacoes (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id  uuid references consultoria_clientes(id) on delete cascade,
  arquivo     text not null check (length(arquivo) between 1 and 200),
  total       int not null default 0 check (total >= 0),
  inseridos   int not null default 0 check (inseridos >= 0),
  atualizados int not null default 0 check (atualizados >= 0),
  rejeitados  int not null default 0 check (rejeitados >= 0),
  erros       jsonb not null default '[]' check (jsonb_typeof(erros) = 'array' and length(erros::text) <= 20000),
  criado_por  uuid default auth.uid() references usuarios(id) on delete set null,
  criado_em   timestamptz not null default now()
);

create table financeiro_lancamentos (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id       uuid references consultoria_clientes(id) on delete cascade,
  escopo           uuid generated always as (coalesce(cliente_id, '00000000-0000-0000-0000-000000000000')) stored,
  tipo             text not null check (tipo in ('receita','despesa')),
  descricao        text not null check (length(trim(descricao)) between 1 and 300),
  valor            numeric(14,2) not null check (valor > 0 and valor < 1000000000000),
  competencia      date,
  vencimento       date,
  pagamento        date,
  status           text not null default 'aberto' check (status in ('aberto','pago','cancelado')),
  categoria_id     uuid references financeiro_categorias(id) on delete set null,
  categoria_origem text check (length(categoria_origem) <= 120),
  pessoa           text check (length(pessoa) <= 150),
  documento        text check (length(documento) <= 80),
  -- chave contra duplicidade: id do sistema de origem ou impressão digital da linha
  chave            text not null check (length(chave) between 1 and 200),
  importacao_id    uuid references financeiro_importacoes(id) on delete set null,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  check (competencia is not null or vencimento is not null or pagamento is not null),
  check (status <> 'pago' or pagamento is not null)
);
create unique index financeiro_lancamentos_chave on financeiro_lancamentos (empresa_id, escopo, chave);
create index on financeiro_lancamentos (empresa_id, escopo, tipo, status);
create index on financeiro_lancamentos (importacao_id);

-- De-para: categoria escrita no arquivo do cliente → categoria do plano S.I.
create table financeiro_depara (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id   uuid references consultoria_clientes(id) on delete cascade,
  escopo       uuid generated always as (coalesce(cliente_id, '00000000-0000-0000-0000-000000000000')) stored,
  origem       text not null check (length(trim(origem)) between 1 and 120),
  categoria_id uuid not null references financeiro_categorias(id) on delete cascade
);
create unique index financeiro_depara_origem on financeiro_depara (empresa_id, escopo, lower(origem));

-- Modelo de colunas salvo: na próxima importação do mesmo layout, o mapeamento já vem pronto.
create table financeiro_modelos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id  uuid references consultoria_clientes(id) on delete cascade,
  escopo      uuid generated always as (coalesce(cliente_id, '00000000-0000-0000-0000-000000000000')) stored,
  assinatura  text not null check (length(assinatura) between 1 and 2000),
  mapa        jsonb not null check (jsonb_typeof(mapa) = 'object' and length(mapa::text) <= 4000),
  criado_em   timestamptz not null default now()
);
create unique index financeiro_modelos_assinatura on financeiro_modelos (empresa_id, escopo, assinatura);

do $$
declare t text;
begin
  foreach t in array array['financeiro_categorias','financeiro_importacoes','financeiro_lancamentos','financeiro_depara','financeiro_modelos'] loop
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

grant insert (id, cliente_id, nome, grupo) on financeiro_categorias to authenticated;
grant update (nome, grupo) on financeiro_categorias to authenticated;
grant insert (id, cliente_id, arquivo, total, inseridos, atualizados, rejeitados, erros) on financeiro_importacoes to authenticated;
grant update (inseridos, atualizados, rejeitados, erros) on financeiro_importacoes to authenticated;
grant insert (id, cliente_id, tipo, descricao, valor, competencia, vencimento, pagamento, status, categoria_id, categoria_origem, pessoa, documento, chave, importacao_id)
  on financeiro_lancamentos to authenticated;
grant update (tipo, descricao, valor, competencia, vencimento, pagamento, status, categoria_id, categoria_origem, pessoa, documento, importacao_id, atualizado_em)
  on financeiro_lancamentos to authenticated;
grant insert (id, cliente_id, origem, categoria_id) on financeiro_depara to authenticated;
grant update (categoria_id) on financeiro_depara to authenticated;
grant insert (id, cliente_id, assinatura, mapa) on financeiro_modelos to authenticated;
grant update (mapa) on financeiro_modelos to authenticated;

-- Referências sempre do mesmo dono (empresa) — e do mesmo escopo, conferido abaixo.
create trigger ref_financeiro_categorias before insert or update on financeiro_categorias for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes');
create trigger ref_financeiro_importacoes before insert or update on financeiro_importacoes for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes');
create trigger ref_financeiro_lancamentos before insert or update on financeiro_lancamentos for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes', 'categoria_id:financeiro_categorias', 'importacao_id:financeiro_importacoes');
create trigger ref_financeiro_depara before insert or update on financeiro_depara for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes', 'categoria_id:financeiro_categorias');
create trigger ref_financeiro_modelos before insert or update on financeiro_modelos for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes');

-- A categoria precisa ser do mesmo escopo (não misturar o plano de dois clientes).
create or replace function trg_fin_mesmo_escopo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.categoria_id is not null and not exists (
    select 1 from financeiro_categorias c where c.id = new.categoria_id and c.cliente_id is not distinct from new.cliente_id) then
    raise exception 'REFERENCIA_INVALIDA' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger fin_mesmo_escopo before insert or update of categoria_id, cliente_id on financeiro_lancamentos
  for each row execute function trg_fin_mesmo_escopo();
create trigger fin_mesmo_escopo before insert or update of categoria_id, cliente_id on financeiro_depara
  for each row execute function trg_fin_mesmo_escopo();
revoke execute on function trg_fin_mesmo_escopo() from public, anon, authenticated;

-- Histórico: importações e plano de contas. Lançamentos importados em lote não geram uma linha cada.
create trigger auditoria after insert or update or delete on financeiro_importacoes for each row execute function trg_auditoria();
create trigger auditoria after insert or update or delete on financeiro_categorias for each row execute function trg_auditoria();

-- Importação em lote, sem duplicar: mesma chave = atualiza. Roda com as permissões de quem chama (RLS vale).
-- Devolve {inseridos, atualizados}. Até 2000 linhas por chamada.
create or replace function financeiro_importar(p_cliente uuid, p_importacao uuid, p_linhas jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare v_ins int; v_upd int;
begin
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 2000 then
    raise exception 'LOTE_INVALIDO' using errcode = 'P0001';
  end if;
  if not fin_pode_editar(current_empresa_id(), p_cliente) then
    raise exception 'SEM_PERMISSAO' using errcode = 'P0001';
  end if;
  with dados as (
    select * from jsonb_to_recordset(p_linhas) as x(tipo text, descricao text, valor numeric, competencia date, vencimento date,
      pagamento date, status text, categoria_id uuid, categoria_origem text, pessoa text, documento text, chave text)
  ), gravados as (
    insert into financeiro_lancamentos as l (cliente_id, tipo, descricao, valor, competencia, vencimento, pagamento, status,
      categoria_id, categoria_origem, pessoa, documento, chave, importacao_id)
    select p_cliente, tipo, descricao, valor, competencia, vencimento, pagamento, coalesce(status, 'aberto'),
      categoria_id, categoria_origem, pessoa, documento, chave, p_importacao from dados
    on conflict (empresa_id, escopo, chave) do update set
      tipo = excluded.tipo, descricao = excluded.descricao, valor = excluded.valor, competencia = excluded.competencia,
      vencimento = excluded.vencimento, pagamento = excluded.pagamento, status = excluded.status,
      categoria_id = coalesce(excluded.categoria_id, l.categoria_id), categoria_origem = excluded.categoria_origem,
      pessoa = excluded.pessoa, documento = excluded.documento, importacao_id = excluded.importacao_id, atualizado_em = now()
    returning (xmax = 0) as novo
  )
  select count(*) filter (where novo), count(*) filter (where not novo) into v_ins, v_upd from gravados;
  return jsonb_build_object('inseridos', v_ins, 'atualizados', v_upd);
end $$;
revoke execute on function financeiro_importar(uuid, uuid, jsonb) from public, anon;
grant execute on function financeiro_importar(uuid, uuid, jsonb) to authenticated;
revoke execute on function fin_pode_ler(uuid, uuid), fin_pode_editar(uuid, uuid) from public, anon;
grant execute on function fin_pode_ler(uuid, uuid), fin_pode_editar(uuid, uuid) to authenticated;
