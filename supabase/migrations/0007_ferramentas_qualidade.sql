-- =====================================================================
-- 0007 — Estúdio Kaizen (ferramentas da qualidade)
--  Ishikawa, 5 Porquês e Mapeamento de processos. O conteúdo de cada análise
--  fica em `dados` (JSON); o formato está em src/domain/ferramentas.ts.
--  Mesmos controles das outras tabelas: RLS forçada, mesma empresa, auditoria,
--  limites de tamanho e UPDATE só nas colunas editáveis.
-- =====================================================================
create table ferramentas (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  tipo           text not null check (tipo in ('ishikawa', 'cinco_porques', 'processo')),
  titulo         text not null check (char_length(titulo) between 1 and 200),
  descricao      text check (char_length(descricao) <= 10000),
  dados          jsonb not null default '{}'::jsonb
                 check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 1048576),
  setor_id       uuid references setores(id) on delete set null,
  responsavel_id uuid references usuarios(id) on delete set null,
  kpi_id         uuid references kpis(id) on delete set null,
  iniciativa_id  uuid references iniciativas(id) on delete set null,
  criado_por     uuid references usuarios(id) on delete set null,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  exemplo        boolean not null default false
);
create index on ferramentas (empresa_id, tipo);

-- Autor sempre é quem está logado; não muda depois. Carimbo de atualização.
create or replace function trg_ferramentas_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.criado_por := auth.uid(); end if;
  else
    new.criado_por := old.criado_por;
    new.tipo := old.tipo;
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger ferramentas_autor before insert or update on ferramentas
  for each row execute function trg_ferramentas_autor();

-- RLS: toda a empresa lê; leitor não escreve; edita quem criou ou quem cuida do setor.
alter table ferramentas enable row level security;
alter table ferramentas force row level security;
create policy ferr_select on ferramentas for select using (empresa_id = current_empresa_id());
create policy ferr_insert on ferramentas for insert
  with check (empresa_id = current_empresa_id() and current_perfil() <> 'leitor');
create policy ferr_update on ferramentas for update
  using (empresa_id = current_empresa_id() and current_perfil() <> 'leitor'
         and (criado_por = auth.uid() or pode_editar_setor(setor_id)))
  with check (empresa_id = current_empresa_id() and current_perfil() <> 'leitor');
create policy ferr_delete on ferramentas for delete
  using (empresa_id = current_empresa_id() and current_perfil() <> 'leitor'
         and (criado_por = auth.uid() or pode_editar_setor(setor_id)));

create trigger ref_ferramentas before insert or update on ferramentas for each row
  execute function trg_referencias_mesmo_dono('setor_id:setores', 'responsavel_id:usuarios', 'kpi_id:kpis', 'iniciativa_id:iniciativas');
create trigger auditoria after insert or update or delete on ferramentas
  for each row execute function trg_auditoria();

revoke all on ferramentas from anon, authenticated;
grant select, insert, delete on ferramentas to authenticated;
grant update (titulo, descricao, dados, setor_id, responsavel_id, kpi_id, iniciativa_id) on ferramentas to authenticated;
