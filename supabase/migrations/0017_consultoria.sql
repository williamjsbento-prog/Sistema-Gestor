-- =====================================================================
-- 0017 — Módulo Consultoria (S.I.)
--  Lado S.I.: a empresa marcada como consultoria (empresas.consultoria) mantém
--  a carteira de clientes, os diagnósticos Raio-X, achados, expectativas e
--  anotações internas.
--  Lado do cliente: o Administrador do cliente aceita um código de vínculo
--  (e pode revogar). Com o vínculo ativo, todos da empresa cliente LEEM o
--  diagnóstico completo, os achados e as expectativas; nunca as anotações
--  internas. O cliente só escreve por duas funções: ligar um achado ao plano
--  que criou e ligar uma expectativa a um KPI dele.
--  A marca "consultoria" só muda pelo banco (sem grant): não é um plano à venda.
-- =====================================================================
alter table empresas add column consultoria boolean not null default false;

create or replace function current_e_consultoria() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select consultoria from empresas where id = current_empresa_id()), false)
$$;

create table consultoria_clientes (
  id                   uuid primary key default gen_random_uuid(),
  empresa_id           uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  nome                 text not null check (length(trim(nome)) between 1 and 200),
  cnpj                 text check (length(cnpj) <= 20),
  segmento             text check (length(segmento) <= 100),
  colaboradores        int check (colaboradores between 0 and 1000000),
  contato_nome         text check (length(contato_nome) <= 150),
  contato_email        text check (length(contato_email) <= 200),
  contato_telefone     text check (length(contato_telefone) <= 30),
  consultor_id         uuid references usuarios(id) on delete set null,
  apoio_id             uuid references usuarios(id) on delete set null,
  status               text not null default 'ativo' check (status in ('prospect','ativo','pausado','encerrado')),
  inicio               date,
  criado_em            timestamptz not null default now(),
  -- vínculo com a empresa do cliente no Gestor (só muda pelas funções consultoria_*)
  vinculo_status       text not null default 'sem' check (vinculo_status in ('sem','aguardando','ativo','revogado')),
  vinculo_codigo       text unique,
  vinculo_expira       timestamptz,
  cliente_empresa_id   uuid references empresas(id) on delete set null,
  vinculo_aprovado_em  timestamptz,
  vinculo_aprovado_por text,
  vinculo_revogado_em  timestamptz,
  -- nomes copiados para o cliente ver quem atende (ele não enxerga os usuários da S.I.)
  consultora_nome      text,
  consultor_nome       text,
  apoio_nome           text
);

create table consultoria_diagnosticos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id      uuid not null references consultoria_clientes(id) on delete cascade,
  tipo            text not null default 'inicial' check (tipo in ('inicial','acompanhamento','final')),
  data            date not null default current_date,
  status          text not null default 'em_andamento' check (status in ('em_andamento','concluido')),
  pesos           jsonb not null default '{}' check (jsonb_typeof(pesos) = 'object' and length(pesos::text) <= 500),
  dor_principal   text check (length(dor_principal) <= 2000),
  sucesso_6m      text check (length(sucesso_6m) <= 2000),
  ja_tentaram     text check (length(ja_tentaram) <= 2000),
  dispostos_mudar text check (length(dispostos_mudar) <= 2000),
  criado_por      uuid default auth.uid() references usuarios(id) on delete set null,
  criado_em       timestamptz not null default now()
);

create table consultoria_respostas (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  diagnostico_id uuid not null references consultoria_diagnosticos(id) on delete cascade,
  pergunta       text not null check (pergunta ~ '^[A-Z][1-9]$'),
  nota           int not null check (nota between 1 and 5),
  evidencia      text check (length(evidencia) <= 1000),
  -- Regra do Raio-X: sem evidência, a resposta vale no máximo 3.
  check (nota <= 3 or length(trim(coalesce(evidencia, ''))) > 0),
  unique (diagnostico_id, pergunta)
);

create table consultoria_achados (
  id                     uuid primary key default gen_random_uuid(),
  empresa_id             uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id             uuid not null references consultoria_clientes(id) on delete cascade,
  diagnostico_id         uuid references consultoria_diagnosticos(id) on delete set null,
  area                   text check (area ~ '^[A-Z]$'),
  titulo                 text not null check (length(trim(titulo)) between 1 and 200),
  situacao               text check (length(situacao) <= 2000),
  evidencia              text check (length(evidencia) <= 2000),
  impacto                text check (length(impacto) <= 2000),
  recomendacao           text check (length(recomendacao) <= 2000),
  prioridade             text not null default 'media' check (prioridade in ('alta','media','baixa')),
  status                 text not null default 'aberto' check (status in ('aberto','em_plano','resolvido')),
  cliente_iniciativa_id  uuid,           -- plano criado no Gestor do cliente (sem FK: é de outra empresa)
  cliente_plano_codigo   text,
  criado_em              timestamptz not null default now()
);

create table consultoria_expectativas (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id      uuid not null references consultoria_clientes(id) on delete cascade,
  pergunta        text not null check (length(trim(pergunta)) between 1 and 300),
  resposta        text check (length(resposta) <= 2000),
  como_medir      text check (length(como_medir) <= 1000),
  resultado       text check (length(resultado) <= 2000),
  situacao        text not null default 'pendente' check (situacao in ('pendente','atingida','parcial','nao_atingida')),
  cliente_kpi_id  uuid,                  -- KPI do cliente (sem FK: é de outra empresa)
  cliente_kpi_nome text,
  ordem           int not null default 0
);

create table consultoria_notas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  cliente_id  uuid not null references consultoria_clientes(id) on delete cascade,
  texto       text not null check (length(trim(texto)) between 1 and 5000),
  autor_id    uuid default auth.uid() references usuarios(id) on delete set null,
  criado_em   timestamptz not null default now()
);

create index on consultoria_clientes (empresa_id);
create index on consultoria_clientes (cliente_empresa_id) where vinculo_status = 'ativo';
create index on consultoria_diagnosticos (cliente_id);
create index on consultoria_respostas (diagnostico_id);
create index on consultoria_achados (cliente_id);
create index on consultoria_expectativas (cliente_id);
create index on consultoria_notas (cliente_id);

-- ---------------------------------------------------------------------
-- Quem pode o quê
-- ---------------------------------------------------------------------
-- Equipe da S.I. que edita um cliente: o Administrador, o consultor responsável e o de apoio.
create or replace function pode_editar_consultoria(p_cliente uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select current_e_consultoria() and exists (
    select 1 from consultoria_clientes c
    where c.id = p_cliente and c.empresa_id = current_empresa_id()
      and current_perfil() <> 'leitor'
      and (is_admin() or c.consultor_id = auth.uid() or c.apoio_id = auth.uid()))
$$;
-- A empresa cliente, com vínculo ativo, enxerga o que é dela.
create or replace function cliente_ve_consultoria(p_cliente uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from consultoria_clientes c
    where c.id = p_cliente and c.vinculo_status = 'ativo' and c.cliente_empresa_id = current_empresa_id())
$$;
create or replace function cliente_do_diagnostico(p_diag uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select cliente_id from consultoria_diagnosticos where id = p_diag
$$;
create or replace function da_si(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_empresa = current_empresa_id() and current_e_consultoria()
$$;

alter table consultoria_clientes enable row level security;     alter table consultoria_clientes force row level security;
alter table consultoria_diagnosticos enable row level security; alter table consultoria_diagnosticos force row level security;
alter table consultoria_respostas enable row level security;    alter table consultoria_respostas force row level security;
alter table consultoria_achados enable row level security;      alter table consultoria_achados force row level security;
alter table consultoria_expectativas enable row level security; alter table consultoria_expectativas force row level security;
alter table consultoria_notas enable row level security;        alter table consultoria_notas force row level security;

create policy cc_select on consultoria_clientes for select using (da_si(empresa_id) or cliente_ve_consultoria(id));
create policy cc_insert on consultoria_clientes for insert with check (da_si(empresa_id) and current_perfil() in ('admin','gestor'));
create policy cc_update on consultoria_clientes for update using (da_si(empresa_id) and pode_editar_consultoria(id)) with check (da_si(empresa_id));
create policy cc_delete on consultoria_clientes for delete using (da_si(empresa_id) and is_admin());

create policy cd_select on consultoria_diagnosticos for select using (da_si(empresa_id) or cliente_ve_consultoria(cliente_id));
create policy cd_write  on consultoria_diagnosticos for all using (da_si(empresa_id) and pode_editar_consultoria(cliente_id)) with check (da_si(empresa_id) and pode_editar_consultoria(cliente_id));

create policy cr_select on consultoria_respostas for select using (da_si(empresa_id) or cliente_ve_consultoria(cliente_do_diagnostico(diagnostico_id)));
create policy cr_write  on consultoria_respostas for all using (da_si(empresa_id) and pode_editar_consultoria(cliente_do_diagnostico(diagnostico_id)))
  with check (da_si(empresa_id) and pode_editar_consultoria(cliente_do_diagnostico(diagnostico_id)));

create policy ca_select on consultoria_achados for select using (da_si(empresa_id) or cliente_ve_consultoria(cliente_id));
create policy ca_write  on consultoria_achados for all using (da_si(empresa_id) and pode_editar_consultoria(cliente_id)) with check (da_si(empresa_id) and pode_editar_consultoria(cliente_id));

create policy ce_select on consultoria_expectativas for select using (da_si(empresa_id) or cliente_ve_consultoria(cliente_id));
create policy ce_write  on consultoria_expectativas for all using (da_si(empresa_id) and pode_editar_consultoria(cliente_id)) with check (da_si(empresa_id) and pode_editar_consultoria(cliente_id));

-- Anotações internas: só a S.I. (o cliente nunca vê).
create policy cn_select on consultoria_notas for select using (da_si(empresa_id));
create policy cn_insert on consultoria_notas for insert with check (da_si(empresa_id) and pode_editar_consultoria(cliente_id));
create policy cn_delete on consultoria_notas for delete using (da_si(empresa_id) and (is_admin() or autor_id = auth.uid()));

-- Colunas que cada lado pode gravar
revoke all on consultoria_clientes, consultoria_diagnosticos, consultoria_respostas, consultoria_achados, consultoria_expectativas, consultoria_notas from anon, authenticated;
grant select, delete on consultoria_clientes, consultoria_diagnosticos, consultoria_respostas, consultoria_achados, consultoria_expectativas, consultoria_notas to authenticated;
grant all on consultoria_clientes, consultoria_diagnosticos, consultoria_respostas, consultoria_achados, consultoria_expectativas, consultoria_notas to service_role;
grant insert (id, nome, cnpj, segmento, colaboradores, contato_nome, contato_email, contato_telefone, consultor_id, apoio_id, status, inicio) on consultoria_clientes to authenticated;
grant update (nome, cnpj, segmento, colaboradores, contato_nome, contato_email, contato_telefone, consultor_id, apoio_id, status, inicio) on consultoria_clientes to authenticated;
grant insert (id, cliente_id, tipo, data, status, pesos, dor_principal, sucesso_6m, ja_tentaram, dispostos_mudar) on consultoria_diagnosticos to authenticated;
grant update (tipo, data, status, pesos, dor_principal, sucesso_6m, ja_tentaram, dispostos_mudar) on consultoria_diagnosticos to authenticated;
grant insert (id, diagnostico_id, pergunta, nota, evidencia) on consultoria_respostas to authenticated;
grant update (nota, evidencia) on consultoria_respostas to authenticated;
grant insert (id, cliente_id, diagnostico_id, area, titulo, situacao, evidencia, impacto, recomendacao, prioridade, status) on consultoria_achados to authenticated;
grant update (area, titulo, situacao, evidencia, impacto, recomendacao, prioridade, status) on consultoria_achados to authenticated;
grant insert (id, cliente_id, pergunta, resposta, como_medir, resultado, situacao, ordem) on consultoria_expectativas to authenticated;
grant update (pergunta, resposta, como_medir, resultado, situacao, ordem) on consultoria_expectativas to authenticated;
grant insert (id, cliente_id, texto) on consultoria_notas to authenticated;

-- Referências sempre da própria S.I.
create trigger ref_consultoria_clientes before insert or update on consultoria_clientes for each row
  execute function trg_referencias_mesmo_dono('consultor_id:usuarios', 'apoio_id:usuarios');
create trigger ref_consultoria_diagnosticos before insert or update on consultoria_diagnosticos for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes');
create trigger ref_consultoria_respostas before insert or update on consultoria_respostas for each row
  execute function trg_referencias_mesmo_dono('diagnostico_id:consultoria_diagnosticos');
create trigger ref_consultoria_achados before insert or update on consultoria_achados for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes', 'diagnostico_id:consultoria_diagnosticos');
create trigger ref_consultoria_expectativas before insert or update on consultoria_expectativas for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes');
create trigger ref_consultoria_notas before insert or update on consultoria_notas for each row
  execute function trg_referencias_mesmo_dono('cliente_id:consultoria_clientes');

do $$
declare t text;
begin
  foreach t in array array['consultoria_clientes','consultoria_diagnosticos','consultoria_respostas','consultoria_achados','consultoria_expectativas','consultoria_notas'] loop
    execute format('create trigger auditoria after insert or update or delete on %I for each row execute function trg_auditoria()', t);
  end loop;
end $$;

-- Nomes que o cliente vê (copiados a cada mudança de consultor).
create or replace function trg_consultoria_nomes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.consultora_nome := (select nome from empresas where id = new.empresa_id);
  new.consultor_nome  := (select nome from usuarios where id = new.consultor_id);
  new.apoio_nome      := (select nome from usuarios where id = new.apoio_id);
  return new;
end $$;
create trigger consultoria_nomes before insert or update of consultor_id, apoio_id, empresa_id on consultoria_clientes
  for each row execute function trg_consultoria_nomes();

-- ---------------------------------------------------------------------
-- Vínculo: a S.I. gera o código; o Administrador do cliente confere e aceita; qualquer lado encerra.
-- ---------------------------------------------------------------------
create or replace function consultoria_gerar_codigo(p_cliente uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_cod text;
begin
  if not pode_editar_consultoria(p_cliente) then raise exception 'Você não tem permissão para isso.' using errcode = '42501'; end if;
  if exists (select 1 from consultoria_clientes where id = p_cliente and vinculo_status = 'ativo') then
    raise exception 'Este cliente já está vinculado.';
  end if;
  v_cod := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  v_cod := substr(v_cod, 1, 4) || '-' || substr(v_cod, 5, 4) || '-' || substr(v_cod, 9, 4);
  update consultoria_clientes set vinculo_status = 'aguardando', vinculo_codigo = v_cod, vinculo_expira = now() + interval '7 days'
   where id = p_cliente;
  return v_cod;
end $$;

-- Mostra ao Administrador do cliente QUEM está pedindo acesso antes de aceitar.
create or replace function consultoria_conferir_codigo(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c consultoria_clientes;
begin
  if not is_admin() then raise exception 'Somente o Administrador pode aprovar o acesso.' using errcode = '42501'; end if;
  select * into c from consultoria_clientes
   where vinculo_codigo = upper(trim(p_codigo)) and vinculo_status = 'aguardando' and vinculo_expira > now();
  if c.id is null then raise exception 'Código inválido ou vencido. Peça um novo código à consultoria.'; end if;
  return jsonb_build_object('consultoria', c.consultora_nome, 'cliente', c.nome, 'consultor', c.consultor_nome, 'apoio', c.apoio_nome);
end $$;

create or replace function consultoria_aceitar(p_codigo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c consultoria_clientes; v_nome text;
begin
  if not is_admin() then raise exception 'Somente o Administrador pode aprovar o acesso.' using errcode = '42501'; end if;
  select * into c from consultoria_clientes
   where vinculo_codigo = upper(trim(p_codigo)) and vinculo_status = 'aguardando' and vinculo_expira > now()
   for update;
  if c.id is null then raise exception 'Código inválido ou vencido. Peça um novo código à consultoria.'; end if;
  if c.empresa_id = current_empresa_id() then raise exception 'Use o código no Gestor da empresa cliente.'; end if;
  select nome into v_nome from usuarios where id = auth.uid();
  update consultoria_clientes set vinculo_status = 'ativo', cliente_empresa_id = current_empresa_id(), vinculo_codigo = null,
         vinculo_expira = null, vinculo_aprovado_em = now(), vinculo_aprovado_por = v_nome, vinculo_revogado_em = null
   where id = c.id;
  insert into auditoria (empresa_id, usuario_id, tabela, operacao, registro_id, antes, depois)
  values (current_empresa_id(), auth.uid(), 'consultoria_vinculo', 'INSERT', c.id::text, null,
          jsonb_build_object('consultoria', c.consultora_nome, 'acao', 'acesso aprovado'));
  return c.id;
end $$;

create or replace function consultoria_encerrar_vinculo(p_cliente uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c consultoria_clientes;
begin
  select * into c from consultoria_clientes where id = p_cliente for update;
  if c.id is null or not ((c.cliente_empresa_id = current_empresa_id() and c.vinculo_status = 'ativo' and is_admin())
                          or pode_editar_consultoria(p_cliente)) then
    raise exception 'Você não tem permissão para isso.' using errcode = '42501';
  end if;
  update consultoria_clientes set vinculo_status = case when vinculo_status = 'ativo' then 'revogado' else 'sem' end,
         vinculo_codigo = null, vinculo_expira = null, vinculo_revogado_em = case when vinculo_status = 'ativo' then now() end
   where id = p_cliente;
  if c.cliente_empresa_id is not null and c.vinculo_status = 'ativo' then
    insert into auditoria (empresa_id, usuario_id, tabela, operacao, registro_id, antes, depois)
    values (c.cliente_empresa_id, auth.uid(), 'consultoria_vinculo', 'DELETE', c.id::text,
            jsonb_build_object('consultoria', c.consultora_nome), jsonb_build_object('acao', 'acesso encerrado'));
  end if;
end $$;

-- O cliente liga o achado ao plano de ação que ele criou no Gestor dele.
create or replace function consultoria_marcar_plano(p_achado uuid, p_iniciativa uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a consultoria_achados; v_cod text;
begin
  select * into a from consultoria_achados where id = p_achado;
  if a.id is null or not cliente_ve_consultoria(a.cliente_id) or not pode_editar_iniciativa(p_iniciativa) then
    raise exception 'Você não tem permissão para isso.' using errcode = '42501';
  end if;
  select codigo into v_cod from iniciativas where id = p_iniciativa and empresa_id = current_empresa_id();
  update consultoria_achados set cliente_iniciativa_id = p_iniciativa, cliente_plano_codigo = v_cod,
         status = case when status = 'aberto' then 'em_plano' else status end
   where id = p_achado;
end $$;

-- O cliente diz qual KPI dele mede a expectativa (nulo = desliga).
create or replace function consultoria_ligar_kpi(p_expectativa uuid, p_kpi uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e consultoria_expectativas; v_nome text;
begin
  select * into e from consultoria_expectativas where id = p_expectativa;
  if e.id is null or not cliente_ve_consultoria(e.cliente_id) or current_perfil() = 'leitor' then
    raise exception 'Você não tem permissão para isso.' using errcode = '42501';
  end if;
  if p_kpi is not null then
    select nome into v_nome from kpis where id = p_kpi and empresa_id = current_empresa_id();
    if v_nome is null then raise exception 'REFERENCIA_INVALIDA:kpi' using errcode = '42501'; end if;
  end if;
  update consultoria_expectativas set cliente_kpi_id = p_kpi, cliente_kpi_nome = v_nome where id = p_expectativa;
end $$;

revoke execute on function current_e_consultoria(), pode_editar_consultoria(uuid), cliente_ve_consultoria(uuid), cliente_do_diagnostico(uuid), da_si(uuid),
  trg_consultoria_nomes(), consultoria_gerar_codigo(uuid), consultoria_conferir_codigo(text), consultoria_aceitar(text),
  consultoria_encerrar_vinculo(uuid), consultoria_marcar_plano(uuid, uuid), consultoria_ligar_kpi(uuid, uuid) from public, anon;
grant execute on function current_e_consultoria(), pode_editar_consultoria(uuid), cliente_ve_consultoria(uuid), cliente_do_diagnostico(uuid), da_si(uuid),
  consultoria_gerar_codigo(uuid), consultoria_conferir_codigo(text), consultoria_aceitar(text),
  consultoria_encerrar_vinculo(uuid), consultoria_marcar_plano(uuid, uuid), consultoria_ligar_kpi(uuid, uuid) to authenticated;
revoke execute on function trg_consultoria_nomes() from authenticated;
