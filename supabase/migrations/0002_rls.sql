-- =====================================================================
-- Gestor — 0002: Row Level Security
-- Regra geral: só a própria empresa (empresa_id = current_empresa_id()).
-- Escrita segue a tabela "Níveis de acesso" do PROMPT 0.
-- Meu espaço: usuario_id = auth.uid() — nem o Administrador acessa.
-- =====================================================================

-- ---------- Funções de permissão ----------
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_perfil() = 'admin', false)
$$;

-- Admin: tudo. Gestor: só o próprio setor.
create or replace function pode_editar_setor(p_setor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin()
      or (current_perfil() = 'gestor' and p_setor is not null and p_setor = current_setor_id())
$$;

create or replace function pode_editar_iniciativa(p_iniciativa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from iniciativas i
    where i.id = p_iniciativa and i.empresa_id = current_empresa_id()
      and pode_editar_setor(i.setor_id)
  )
$$;

create or replace function pode_editar_kpi(p_kpi uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from kpis k
    where k.id = p_kpi and k.empresa_id = current_empresa_id()
      and pode_editar_setor(k.setor_id)
  )
$$;

-- Lançar resultado: Admin, Gestor do setor ou Membro responsável pelo KPI.
create or replace function pode_lancar_kpi(p_kpi uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from kpis k
    where k.id = p_kpi and k.empresa_id = current_empresa_id()
      and ( pode_editar_setor(k.setor_id)
         or (current_perfil() = 'membro' and k.responsavel_id = auth.uid()) )
  )
$$;

-- Editar ação: Admin, Gestor do setor da iniciativa, Membro responsável ou apoio.
create or replace function pode_editar_acao(p_iniciativa uuid, p_resp uuid, p_apoio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select pode_editar_iniciativa(p_iniciativa)
      or (current_perfil() = 'membro' and auth.uid() in (p_resp, p_apoio))
$$;

-- ---------- Habilitar RLS em todas as tabelas ----------
do $$
declare t text;
begin
  foreach t in array array[
    'empresas','usuarios','convites','convite_tokens','setores','identidade','valores','perspectivas',
    'objetivos','relacoes_objetivos','kpis','kpi_lancamentos','kpi_analises',
    'iniciativas','iniciativa_kpis','matriz','acoes',
    'fin_categorias','fin_lancamentos','fin_metas','notas',
    'carreira','carreira_marcos','carreira_competencias','carreira_metas'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;

-- ---------- Empresa ----------
create policy empresa_select on empresas for select using (id = current_empresa_id());
create policy empresa_update on empresas for update using (id = current_empresa_id() and is_admin());

-- ---------- Usuários ----------
create policy usuarios_select on usuarios for select using (empresa_id = current_empresa_id());
create policy usuarios_admin  on usuarios for update using (empresa_id = current_empresa_id() and is_admin());
create policy usuarios_self   on usuarios for update using (id = auth.uid());
-- Quem não é admin não pode mudar o próprio perfil, setor, empresa ou situação.
create or replace function trg_usuarios_protege() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() then
    if new.perfil is distinct from old.perfil or new.setor_id is distinct from old.setor_id
       or new.empresa_id is distinct from old.empresa_id or new.ativo is distinct from old.ativo then
      raise exception 'Somente o Administrador altera perfil, setor ou situação.';
    end if;
  end if;
  if new.empresa_id is distinct from old.empresa_id then
    raise exception 'Não é possível trocar a empresa de um usuário.';
  end if;
  return new;
end $$;
create trigger usuarios_protege before update on usuarios
  for each row execute function trg_usuarios_protege();

-- ---------- Tabelas administradas só pelo Administrador ----------
-- Leitura para toda a empresa; escrita só admin.
do $$
declare t text;
begin
  foreach t in array array['setores','convites','identidade','valores','perspectivas','objetivos','relacoes_objetivos'] loop
    execute format('create policy %1$s_select on %1$I for select using (empresa_id = current_empresa_id())', t);
    execute format('create policy %1$s_write on %1$I for all using (empresa_id = current_empresa_id() and is_admin()) with check (empresa_id = current_empresa_id() and is_admin())', t);
  end loop;
end $$;
-- Convites: só o admin enxerga a lista.
drop policy convites_select on convites;

-- ---------- KPIs ----------
create policy kpis_select on kpis for select using (empresa_id = current_empresa_id());
create policy kpis_write  on kpis for all
  using (empresa_id = current_empresa_id() and pode_editar_setor(setor_id))
  with check (empresa_id = current_empresa_id() and pode_editar_setor(setor_id));

create policy lanc_select on kpi_lancamentos for select using (empresa_id = current_empresa_id());
create policy lanc_write  on kpi_lancamentos for all
  using (empresa_id = current_empresa_id() and pode_lancar_kpi(kpi_id))
  with check (empresa_id = current_empresa_id() and pode_lancar_kpi(kpi_id));

create policy analises_select on kpi_analises for select using (empresa_id = current_empresa_id());
create policy analises_write  on kpi_analises for all
  using (empresa_id = current_empresa_id() and pode_lancar_kpi(kpi_id) and current_plano() = 'profissional')
  with check (empresa_id = current_empresa_id() and pode_lancar_kpi(kpi_id) and current_plano() = 'profissional');

-- ---------- Iniciativas ----------
create policy ini_select on iniciativas for select using (empresa_id = current_empresa_id());
create policy ini_write  on iniciativas for all
  using (empresa_id = current_empresa_id() and pode_editar_setor(setor_id))
  with check (empresa_id = current_empresa_id() and pode_editar_setor(setor_id));

create policy inikpi_select on iniciativa_kpis for select using (empresa_id = current_empresa_id());
create policy inikpi_write  on iniciativa_kpis for all
  using (pode_editar_iniciativa(iniciativa_id)) with check (pode_editar_iniciativa(iniciativa_id));

create policy matriz_select on matriz for select using (empresa_id = current_empresa_id());
create policy matriz_write  on matriz for all
  using (pode_editar_iniciativa(iniciativa_id)) with check (pode_editar_iniciativa(iniciativa_id));

-- ---------- Ações ----------
create policy acoes_select on acoes for select using (empresa_id = current_empresa_id());
create policy acoes_insert on acoes for insert
  with check (empresa_id = current_empresa_id() and pode_editar_iniciativa(iniciativa_id));
create policy acoes_delete on acoes for delete
  using (empresa_id = current_empresa_id() and pode_editar_iniciativa(iniciativa_id));
create policy acoes_update on acoes for update
  using (empresa_id = current_empresa_id() and pode_editar_acao(iniciativa_id, responsavel_id, apoio_id))
  with check (empresa_id = current_empresa_id() and pode_editar_acao(iniciativa_id, responsavel_id, apoio_id));

-- Membro só atualiza execução da ação (não troca responsável, iniciativa nem texto principal).
create or replace function trg_acoes_membro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_perfil() = 'membro' and not pode_editar_iniciativa(old.iniciativa_id) then
    if new.iniciativa_id is distinct from old.iniciativa_id
       or new.responsavel_id is distinct from old.responsavel_id
       or new.apoio_id is distinct from old.apoio_id then
      raise exception 'Membro não pode mudar responsável, apoio ou plano da ação.';
    end if;
  end if;
  return new;
end $$;
create trigger acoes_membro before update on acoes for each row execute function trg_acoes_membro();

-- ---------- Meu espaço: só o dono ----------
do $$
declare t text;
begin
  foreach t in array array['fin_categorias','fin_lancamentos','fin_metas','notas',
                           'carreira','carreira_marcos','carreira_competencias','carreira_metas'] loop
    execute format('create policy %1$s_dono on %1$I for all using (usuario_id = auth.uid()) with check (usuario_id = auth.uid())', t);
  end loop;
end $$;

-- ---------- Storage: logos e fotos ----------
-- Bucket público só de imagens rasterizadas (PNG/JPEG/WebP) de até 2 MB. SVG não é aceito:
-- pode carregar script. O app converte SVG em PNG antes de enviar (e remove o EXIF das fotos).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Logo: {empresa_id}/logo.png — só o admin da própria empresa grava.
create policy logos_write on storage.objects for all to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = current_empresa_id()::text and is_admin())
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = current_empresa_id()::text and is_admin());
-- Foto: fotos/{usuario_id}/foto.png — cada um grava só a própria pasta.
create policy fotos_write on storage.objects for all to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = 'fotos' and (storage.foldername(name))[2] = auth.uid()::text)
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = 'fotos' and (storage.foldername(name))[2] = auth.uid()::text);
