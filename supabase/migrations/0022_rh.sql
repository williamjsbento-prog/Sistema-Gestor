-- Gestão de Pessoas (RH) — Fase 1: colaboradores, cargos, salários (histórico), feedbacks e lembretes.
-- Departamentos = setores (já existentes). Sem CPF, sem dados de saúde (LGPD: o mínimo para a gestão).
--
-- Níveis de acesso (conferidos no banco):
--   Administrador ........ tudo.
--   RH ................... pessoas escolhidas pelo Administrador (rh_config): todos os cadastros, salários e feedbacks.
--   Gestor ............... com acesso ao módulo RH: a própria equipe (subordinados diretos e indiretos) e os feedbacks dela;
--                          não vê salários da equipe.
--   Colaborador .......... os próprios dados, o próprio histórico salarial e os feedbacks liberados para ele.

create table rh_config (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  usuarios_rh uuid[] not null default '{}' check (cardinality(usuarios_rh) <= 50)
);
create unique index rh_config_empresa on rh_config (empresa_id);

create table rh_cargos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  nome        text not null check (length(trim(nome)) between 1 and 120),
  setor_id    uuid references setores(id) on delete set null,
  descricao   text check (length(descricao) <= 4000),
  faixa_min   numeric(12,2) check (faixa_min >= 0),
  faixa_max   numeric(12,2) check (faixa_max >= 0),
  criado_em   timestamptz not null default now(),
  check (faixa_min is null or faixa_max is null or faixa_max >= faixa_min)
);
create unique index rh_cargos_nome on rh_cargos (empresa_id, lower(nome));

create table rh_colaboradores (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  nome                text not null check (length(trim(nome)) between 1 and 150),
  email               text check (length(email) <= 200),
  telefone            text check (length(telefone) <= 40),
  nascimento          date check (nascimento between '1900-01-01' and '2100-01-01'),
  admissao            date check (admissao between '1950-01-01' and '2100-01-01'),
  desligamento        date,
  motivo_desligamento text check (motivo_desligamento in ('pedido','dispensa_sem_justa','dispensa_justa','fim_contrato','acordo','aposentadoria','outro')),
  tipo_contrato       text not null default 'clt' check (tipo_contrato in ('clt','pj','estagio','temporario','autonomo','socio','outro')),
  situacao            text not null default 'ativo' check (situacao in ('ativo','ferias','afastado','desligado')),
  cargo_id            uuid references rh_cargos(id) on delete set null,
  setor_id            uuid references setores(id) on delete set null,
  gestor_id           uuid references rh_colaboradores(id) on delete set null,
  usuario_id          uuid references usuarios(id) on delete set null,
  escolaridade        text check (escolaridade in ('fundamental_incompleto','fundamental','medio_incompleto','medio','tecnico',
                        'superior_incompleto','superior','pos','mestrado','doutorado')),
  formacoes           jsonb not null default '[]' check (jsonb_typeof(formacoes) = 'array' and length(formacoes::text) <= 20000),
  observacoes         text check (length(observacoes) <= 4000),
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  check (desligamento is null or admissao is null or desligamento >= admissao),
  check (situacao <> 'desligado' or desligamento is not null),
  check (gestor_id is null or gestor_id <> id)
);
create unique index rh_colaboradores_usuario on rh_colaboradores (empresa_id, usuario_id) where usuario_id is not null;
create index on rh_colaboradores (empresa_id, gestor_id);

create table rh_salarios (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  colaborador_id uuid not null references rh_colaboradores(id) on delete cascade,
  vigencia       date not null,
  valor          numeric(12,2) not null check (valor > 0 and valor < 10000000),
  motivo         text not null default 'ajuste' check (motivo in ('admissao','promocao','merito','dissidio','ajuste','enquadramento','outro')),
  observacao     text check (length(observacao) <= 1000),
  criado_por     uuid default auth.uid() references usuarios(id) on delete set null,
  criado_em      timestamptz not null default now()
);
create index on rh_salarios (colaborador_id, vigencia);

create table rh_feedbacks (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  colaborador_id      uuid not null references rh_colaboradores(id) on delete cascade,
  data                date not null default current_date,
  tipo                text not null check (tipo in ('reconhecimento','construtivo','alinhamento','advertencia')),
  texto               text not null check (length(trim(texto)) between 1 and 4000),
  combinados          text check (length(combinados) <= 2000),
  visivel_colaborador boolean not null default false,
  autor_id            uuid default auth.uid() references usuarios(id) on delete set null,
  criado_em           timestamptz not null default now()
);
create index on rh_feedbacks (colaborador_id, data);

create table rh_lembretes (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  colaborador_id uuid references rh_colaboradores(id) on delete cascade,
  data           date not null,
  titulo         text not null check (length(trim(titulo)) between 1 and 200),
  tipo           text not null default 'outro' check (tipo in ('ferias','exame','documento','experiencia','reuniao','treinamento','outro')),
  concluido      boolean not null default false,
  criado_por     uuid default auth.uid() references usuarios(id) on delete set null,
  criado_em      timestamptz not null default now()
);
create index on rh_lembretes (empresa_id, data);

-- ---------------------------------------------------------------- funções de acesso
create or replace function rh_e_rh() returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (select 1 from rh_config where empresa_id = current_empresa_id() and auth.uid() = any(usuarios_rh))
$$;
create or replace function rh_meu_colaborador() returns uuid
language sql stable security definer set search_path = public as $$
  select id from rh_colaboradores where empresa_id = current_empresa_id() and usuario_id = auth.uid() limit 1
$$;
-- Equipe do gestor logado: subordinados diretos e indiretos (só com acesso ao módulo RH).
create or replace function rh_minha_equipe() returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive eq(id) as (
    select c.id from rh_colaboradores c
     where c.empresa_id = current_empresa_id() and c.gestor_id = rh_meu_colaborador() and tem_modulo('rh')
    union
    select c.id from rh_colaboradores c join eq on c.gestor_id = eq.id where c.empresa_id = current_empresa_id()
  ) select id from eq
$$;
create or replace function rh_ve_colaborador(p_colab uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select rh_e_rh() or p_colab = rh_meu_colaborador() or p_colab in (select rh_minha_equipe())
$$;
-- Quem pode usar a tela do módulo RH (para o menu): RH/Administrador ou gestor com acesso ao módulo.
create or replace function rh_acesso_modulo() returns boolean
language sql stable security definer set search_path = public as $$
  select rh_e_rh() or (tem_modulo('rh') and current_perfil() in ('admin','gestor'))
$$;

-- ---------------------------------------------------------------- RLS
do $$
declare t text;
begin
  foreach t in array array['rh_config','rh_cargos','rh_colaboradores','rh_salarios','rh_feedbacks','rh_lembretes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;

create policy rh_select on rh_config for select using (empresa_id = current_empresa_id());
create policy rh_insert on rh_config for insert with check (empresa_id = current_empresa_id() and is_admin());
create policy rh_update on rh_config for update using (empresa_id = current_empresa_id() and is_admin()) with check (empresa_id = current_empresa_id() and is_admin());
create policy rh_delete on rh_config for delete using (empresa_id = current_empresa_id() and is_admin());

create policy rh_select on rh_cargos for select using (empresa_id = current_empresa_id() and (rh_acesso_modulo() or rh_meu_colaborador() is not null));
create policy rh_insert on rh_cargos for insert with check (empresa_id = current_empresa_id() and rh_e_rh());
create policy rh_update on rh_cargos for update using (empresa_id = current_empresa_id() and rh_e_rh()) with check (empresa_id = current_empresa_id() and rh_e_rh());
create policy rh_delete on rh_cargos for delete using (empresa_id = current_empresa_id() and rh_e_rh());

create policy rh_select on rh_colaboradores for select using (empresa_id = current_empresa_id() and rh_ve_colaborador(id));
create policy rh_insert on rh_colaboradores for insert with check (empresa_id = current_empresa_id() and rh_e_rh());
create policy rh_update on rh_colaboradores for update using (empresa_id = current_empresa_id() and rh_e_rh()) with check (empresa_id = current_empresa_id() and rh_e_rh());
create policy rh_delete on rh_colaboradores for delete using (empresa_id = current_empresa_id() and rh_e_rh());

-- salário: RH/Administrador; o colaborador vê só o próprio (o gestor não vê o da equipe)
create policy rh_select on rh_salarios for select using (empresa_id = current_empresa_id() and (rh_e_rh() or colaborador_id = rh_meu_colaborador()));
create policy rh_insert on rh_salarios for insert with check (empresa_id = current_empresa_id() and rh_e_rh());
create policy rh_update on rh_salarios for update using (empresa_id = current_empresa_id() and rh_e_rh()) with check (empresa_id = current_empresa_id() and rh_e_rh());
create policy rh_delete on rh_salarios for delete using (empresa_id = current_empresa_id() and rh_e_rh());

-- feedback: RH e o gestor da equipe registram e veem; o colaborador vê os liberados para ele (nunca os de si mesmo como gestor)
create policy rh_select on rh_feedbacks for select using (empresa_id = current_empresa_id() and (
  rh_e_rh() or colaborador_id in (select rh_minha_equipe()) or (colaborador_id = rh_meu_colaborador() and visivel_colaborador)));
create policy rh_insert on rh_feedbacks for insert with check (empresa_id = current_empresa_id() and autor_id = auth.uid()
  and (rh_e_rh() or colaborador_id in (select rh_minha_equipe())));
create policy rh_update on rh_feedbacks for update using (empresa_id = current_empresa_id() and (rh_e_rh() or autor_id = auth.uid()))
  with check (empresa_id = current_empresa_id() and (rh_e_rh() or (autor_id = auth.uid() and colaborador_id in (select rh_minha_equipe()))));
create policy rh_delete on rh_feedbacks for delete using (empresa_id = current_empresa_id() and (rh_e_rh() or autor_id = auth.uid()));

-- lembretes: RH vê todos; o gestor vê os da equipe e os que criou
create policy rh_select on rh_lembretes for select using (empresa_id = current_empresa_id() and (
  rh_e_rh() or criado_por = auth.uid() or colaborador_id in (select rh_minha_equipe())));
create policy rh_insert on rh_lembretes for insert with check (empresa_id = current_empresa_id() and criado_por = auth.uid() and rh_acesso_modulo()
  and (colaborador_id is null or rh_e_rh() or colaborador_id in (select rh_minha_equipe())));
create policy rh_update on rh_lembretes for update using (empresa_id = current_empresa_id() and (rh_e_rh() or criado_por = auth.uid()))
  with check (empresa_id = current_empresa_id() and (rh_e_rh() or criado_por = auth.uid()));
create policy rh_delete on rh_lembretes for delete using (empresa_id = current_empresa_id() and (rh_e_rh() or criado_por = auth.uid()));

grant insert (id, usuarios_rh) on rh_config to authenticated;
grant update (usuarios_rh) on rh_config to authenticated;
grant insert (id, nome, setor_id, descricao, faixa_min, faixa_max) on rh_cargos to authenticated;
grant update (nome, setor_id, descricao, faixa_min, faixa_max) on rh_cargos to authenticated;
grant insert (id, nome, email, telefone, nascimento, admissao, desligamento, motivo_desligamento, tipo_contrato, situacao, cargo_id, setor_id,
  gestor_id, usuario_id, escolaridade, formacoes, observacoes) on rh_colaboradores to authenticated;
grant update (nome, email, telefone, nascimento, admissao, desligamento, motivo_desligamento, tipo_contrato, situacao, cargo_id, setor_id,
  gestor_id, usuario_id, escolaridade, formacoes, observacoes, atualizado_em) on rh_colaboradores to authenticated;
grant insert (id, colaborador_id, vigencia, valor, motivo, observacao) on rh_salarios to authenticated;
grant update (vigencia, valor, motivo, observacao) on rh_salarios to authenticated;
grant insert (id, colaborador_id, data, tipo, texto, combinados, visivel_colaborador) on rh_feedbacks to authenticated;
grant update (data, tipo, texto, combinados, visivel_colaborador) on rh_feedbacks to authenticated;
grant insert (id, colaborador_id, data, titulo, tipo, concluido) on rh_lembretes to authenticated;
grant update (data, titulo, tipo, concluido) on rh_lembretes to authenticated;

-- ---------------------------------------------------------------- integridade
create trigger ref_rh_cargos before insert or update on rh_cargos for each row
  execute function trg_referencias_mesmo_dono('setor_id:setores');
create trigger ref_rh_colaboradores before insert or update on rh_colaboradores for each row
  execute function trg_referencias_mesmo_dono('cargo_id:rh_cargos', 'setor_id:setores', 'gestor_id:rh_colaboradores', 'usuario_id:usuarios');
create trigger ref_rh_salarios before insert or update on rh_salarios for each row
  execute function trg_referencias_mesmo_dono('colaborador_id:rh_colaboradores');
create trigger ref_rh_feedbacks before insert or update on rh_feedbacks for each row
  execute function trg_referencias_mesmo_dono('colaborador_id:rh_colaboradores');
create trigger ref_rh_lembretes before insert or update on rh_lembretes for each row
  execute function trg_referencias_mesmo_dono('colaborador_id:rh_colaboradores');

-- RH só com pessoas da empresa; gestor não pode formar ciclo (A chefia B que chefia A)
create or replace function trg_rh_config() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from unnest(new.usuarios_rh) u where not exists (select 1 from usuarios x where x.id = u and x.empresa_id = new.empresa_id)) then
    raise exception 'REFERENCIA_INVALIDA' using errcode = 'P0001';
  end if;
  new.usuarios_rh := array(select distinct unnest(new.usuarios_rh));
  return new;
end $$;
create trigger rh_config_valida before insert or update on rh_config for each row execute function trg_rh_config();

create or replace function trg_rh_ciclo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.gestor_id is not null and exists (
    with recursive acima(id) as (
      select new.gestor_id
      union select c.gestor_id from rh_colaboradores c join acima on c.id = acima.id where c.gestor_id is not null
    ) select 1 from acima where id = new.id) then
    raise exception 'GESTOR_CICLO' using errcode = 'P0001', hint = 'Essa pessoa já está acima do gestor escolhido.';
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger rh_ciclo before insert or update of gestor_id on rh_colaboradores for each row execute function trg_rh_ciclo();
revoke execute on function trg_rh_config(), trg_rh_ciclo() from public, anon, authenticated;

-- auditoria de tudo que é sensível
create trigger auditoria after insert or update or delete on rh_config for each row execute function trg_auditoria();
create trigger auditoria after insert or update or delete on rh_colaboradores for each row execute function trg_auditoria();
create trigger auditoria after insert or update or delete on rh_salarios for each row execute function trg_auditoria();
create trigger auditoria after insert or update or delete on rh_feedbacks for each row execute function trg_auditoria();

revoke execute on function rh_e_rh(), rh_meu_colaborador(), rh_minha_equipe(), rh_ve_colaborador(uuid), rh_acesso_modulo() from public, anon;
grant execute on function rh_e_rh(), rh_meu_colaborador(), rh_minha_equipe(), rh_ve_colaborador(uuid), rh_acesso_modulo() to authenticated;
