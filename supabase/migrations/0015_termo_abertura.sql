-- =====================================================================
-- 0015 — Termo de abertura dos projetos
--  * iniciativas: escopo, fora do escopo, objetivo SMART e investimento previsto
--  * projeto_entregas, projeto_itens (premissas e restrições), projeto_riscos
--  * projeto_custos (só no plano Profissional)
--  Quem edita: quem pode editar o projeto (pode_editar_iniciativa). Todos da empresa leem.
-- =====================================================================
alter table iniciativas add column escopo text check (length(escopo) <= 5000);
alter table iniciativas add column fora_escopo text check (length(fora_escopo) <= 5000);
alter table iniciativas add column smart jsonb check (smart is null or (jsonb_typeof(smart) = 'object' and length(smart::text) <= 6000));
alter table iniciativas add column investimento_previsto numeric(14,2) check (investimento_previsto between 0 and 999999999999);
grant update (escopo, fora_escopo, smart, investimento_previsto) on iniciativas to authenticated;

create table projeto_entregas (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  iniciativa_id  uuid not null references iniciativas(id) on delete cascade,
  nome           text not null check (length(nome) between 1 and 300),
  data_prevista  date,
  data_entrega   date,
  responsavel_id uuid references usuarios(id) on delete set null,
  status         text not null default 'prevista' check (status in ('prevista','entregue','aprovada')),
  evidencia      text check (length(evidencia) <= 1000),
  ordem          int not null default 0
);
create table projeto_itens (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  iniciativa_id  uuid not null references iniciativas(id) on delete cascade,
  tipo           text not null check (tipo in ('premissa','restricao')),
  texto          text not null check (length(texto) between 1 and 500),
  quebrada       boolean not null default false,
  ordem          int not null default 0
);
create table projeto_riscos (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  iniciativa_id  uuid not null references iniciativas(id) on delete cascade,
  descricao      text not null check (length(descricao) between 1 and 500),
  probabilidade  text not null default 'media' check (probabilidade in ('baixa','media','alta')),
  impacto        text not null default 'medio' check (impacto in ('baixo','medio','alto')),
  resposta       text not null default 'mitigar' check (resposta in ('evitar','mitigar','transferir','aceitar')),
  acao           text check (length(acao) <= 500),
  responsavel_id uuid references usuarios(id) on delete set null,
  status         text not null default 'aberto' check (status in ('aberto','fechado'))
);
create table projeto_custos (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  iniciativa_id  uuid not null references iniciativas(id) on delete cascade,
  data           date not null default current_date,
  categoria      text not null default 'Outros' check (length(categoria) between 1 and 60),
  descricao      text not null check (length(descricao) between 1 and 300),
  valor          numeric(14,2) not null check (valor between 0 and 999999999999)
);
create index on projeto_entregas (iniciativa_id);
create index on projeto_itens (iniciativa_id);
create index on projeto_riscos (iniciativa_id);
create index on projeto_custos (iniciativa_id);
create index on projeto_entregas (empresa_id);
create index on projeto_itens (empresa_id);
create index on projeto_riscos (empresa_id);
create index on projeto_custos (empresa_id);

do $$
declare t text;
begin
  foreach t in array array['projeto_entregas','projeto_itens','projeto_riscos','projeto_custos'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy %I on %I for select using (empresa_id = current_empresa_id())', t || '_select', t);
    execute format('create trigger auditoria after insert or update or delete on %I for each row execute function trg_auditoria()', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  foreach t in array array['projeto_entregas','projeto_itens','projeto_riscos'] loop
    execute format('create policy %I on %I for all using (empresa_id = current_empresa_id() and pode_editar_iniciativa(iniciativa_id)) with check (empresa_id = current_empresa_id() and pode_editar_iniciativa(iniciativa_id))', t || '_write', t);
  end loop;
end $$;
create policy projeto_custos_write on projeto_custos for all
  using (empresa_id = current_empresa_id() and pode_editar_iniciativa(iniciativa_id) and current_plano() = 'profissional')
  with check (empresa_id = current_empresa_id() and pode_editar_iniciativa(iniciativa_id) and current_plano() = 'profissional');

create trigger ref_projeto_entregas before insert or update on projeto_entregas for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas', 'responsavel_id:usuarios');
create trigger ref_projeto_itens before insert or update on projeto_itens for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas');
create trigger ref_projeto_riscos before insert or update on projeto_riscos for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas', 'responsavel_id:usuarios');
create trigger ref_projeto_custos before insert or update on projeto_custos for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas');

-- O registro não troca de projeto nem de empresa depois de criado (UPDATE só nestas colunas).
grant update (nome, data_prevista, data_entrega, responsavel_id, status, evidencia, ordem) on projeto_entregas to authenticated;
grant update (texto, quebrada, ordem) on projeto_itens to authenticated;
grant update (descricao, probabilidade, impacto, resposta, acao, responsavel_id, status) on projeto_riscos to authenticated;
grant update (data, categoria, descricao, valor) on projeto_custos to authenticated;
