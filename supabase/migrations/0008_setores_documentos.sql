-- =====================================================================
-- 0008 — Setores com subclassificações e Gestão de Documentos
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Setores em árvore (ex.: Operações › Logística › Expedição)
-- ---------------------------------------------------------------------
alter table setores add column pai_id uuid references setores(id) on delete cascade;
alter table setores add constraint setores_pai_diferente check (pai_id is null or pai_id <> id);
create index on setores (empresa_id, pai_id);

create trigger ref_setores before insert or update on setores for each row
  execute function trg_referencias_mesmo_dono('pai_id:setores');

-- Sem ciclos e no máximo 4 níveis (contando a subárvore que está sendo movida).
create or replace function trg_setores_arvore() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nivel int := 1; v_atual uuid := new.pai_id; v_altura int;
begin
  while v_atual is not null loop
    if v_atual = new.id then
      raise exception 'Um setor não pode ficar dentro dele mesmo.' using errcode = '23514';
    end if;
    v_nivel := v_nivel + 1;
    select pai_id into v_atual from setores where id = v_atual;
  end loop;
  with recursive sub as (
    select id, 0 as prof from setores where pai_id = new.id
    union all select s.id, sub.prof + 1 from setores s join sub on s.pai_id = sub.id where sub.prof < 10
  ) select coalesce(max(prof) + 1, 0) into v_altura from sub;
  if v_nivel + v_altura > 4 then
    raise exception 'Use no máximo 4 níveis de setores e subclassificações.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger setores_arvore before insert or update of pai_id on setores
  for each row execute function trg_setores_arvore();

grant update (pai_id) on setores to authenticated;

-- O setor e todas as subclassificações abaixo dele (só da empresa de quem pergunta).
create or replace function setor_e_descendentes(p_setor uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive arv as (
    select id, 0 as prof from setores where id = p_setor and empresa_id = current_empresa_id()
    union all
    select s.id, arv.prof + 1 from setores s join arv on s.pai_id = arv.id where arv.prof < 10
  ) select id from arv
$$;

-- O gestor de um setor cuida também das subclassificações dele.
create or replace function pode_editar_setor(p_setor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin()
      or (current_perfil() = 'gestor' and p_setor is not null and current_setor_id() is not null
          and p_setor in (select setor_e_descendentes(current_setor_id())))
$$;

-- Limite do Essencial conta só setores de primeiro nível: subclassificações são livres.
create or replace function trg_limite() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_total int; v_recurso text; v_limite int;
begin
  if plano_da_empresa(new.empresa_id) = 'profissional' then return new; end if;
  if new.exemplo is true then
    perform checar_cota_exemplo(tg_table_name, new.empresa_id, to_jsonb(new)->>'tipo');
    return new;
  end if;

  v_recurso := tg_argv[0];
  if v_recurso = 'usuarios' then
    select count(*) into v_total from usuarios where empresa_id = new.empresa_id and ativo and not exemplo;
  elsif v_recurso = 'setores' then
    if new.pai_id is not null then return new; end if;
    select count(*) into v_total from setores where empresa_id = new.empresa_id and not exemplo and pai_id is null;
  elsif v_recurso = 'objetivos' then
    select count(*) into v_total from objetivos where empresa_id = new.empresa_id and not exemplo;
  elsif v_recurso = 'kpis' then
    select count(*) into v_total from kpis where empresa_id = new.empresa_id and not exemplo;
  elsif v_recurso = 'iniciativas' then
    if new.tipo = 'plano' then v_recurso := 'planos'; else v_recurso := 'projetos'; end if;
    select count(*) into v_total from iniciativas
      where empresa_id = new.empresa_id and not exemplo
        and (case when new.tipo = 'plano' then tipo = 'plano' else tipo in ('projeto','rotina') end)
        and iniciativa_ativa(id);
  end if;

  v_limite := limite_plano(v_recurso);
  if v_total >= v_limite then
    raise exception 'LIMITE_PLANO:%:%', v_recurso, v_limite using hint = 'Disponível no Profissional';
  end if;
  return new;
end $$;
-- Promover uma subclassificação a setor principal também conta no limite.
create trigger limite_setores_promover before update of pai_id on setores
  for each row when (old.pai_id is not null and new.pai_id is null)
  execute function trg_limite('setores');

-- ---------------------------------------------------------------------
-- 2. Gestão de Documentos
--  documento → versões (Rev. 00, 01, …) → aprovações (revisão, depois aprovação)
--  O STATUS só muda pelas funções doc_* abaixo: ninguém publica um documento
--  sem passar pelo fluxo, nem aprova o que ele mesmo enviou.
-- ---------------------------------------------------------------------
create table documentos (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  codigo              text not null check (codigo ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,29}$'),
  titulo              text not null check (char_length(titulo) between 1 and 200),
  tipo                text not null check (tipo in ('procedimento','instrucao','politica','manual','formulario','registro','outro')),
  setor_id            uuid references setores(id) on delete set null,
  responsavel_id      uuid references usuarios(id) on delete set null,
  status              text not null default 'rascunho' check (status in ('rascunho','vigente','obsoleto')),
  versao_vigente_id   uuid,
  periodicidade_meses int not null default 12 check (periodicidade_meses between 1 and 60),
  proxima_revisao     date,
  criado_por          uuid references usuarios(id) on delete set null,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  exemplo             boolean not null default false,
  unique (empresa_id, codigo)
);

create table documento_versoes (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  documento_id     uuid not null references documentos(id) on delete cascade,
  numero           int not null check (numero between 0 and 999),
  status           text not null default 'rascunho' check (status in ('rascunho','em_aprovacao','reprovada','aprovada','obsoleta')),
  rodada           int not null default 0,
  conteudo         text not null default '' check (char_length(conteudo) <= 200000),
  resumo_alteracao text check (char_length(resumo_alteracao) <= 2000),
  arquivo_caminho  text check (char_length(arquivo_caminho) <= 300),
  arquivo_nome     text check (char_length(arquivo_nome) <= 200),
  criado_por       uuid references usuarios(id) on delete set null,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  enviado_em       timestamptz,
  publicado_em     timestamptz,
  unique (documento_id, numero)
);
alter table documentos add constraint documentos_versao_vigente_fk
  foreign key (versao_vigente_id) references documento_versoes(id) on delete set null;

create table documento_aprovacoes (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references empresas(id) on delete cascade,
  versao_id    uuid not null references documento_versoes(id) on delete cascade,
  rodada       int not null,
  etapa        text not null check (etapa in ('revisao','aprovacao')),
  aprovador_id uuid not null references usuarios(id) on delete cascade,
  decisao      text not null default 'pendente' check (decisao in ('pendente','aprovado','reprovado','cancelado')),
  comentario   text check (char_length(comentario) <= 2000),
  decidido_em  timestamptz,
  unique (versao_id, rodada, etapa, aprovador_id)
);

create table documento_leituras (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  versao_id  uuid not null references documento_versoes(id) on delete cascade,
  usuario_id uuid not null default auth.uid() references usuarios(id) on delete cascade,
  lido_em    timestamptz not null default now(),
  unique (versao_id, usuario_id)
);

create index on documentos (empresa_id, status);
create index on documento_versoes (documento_id);
create index on documento_aprovacoes (aprovador_id, decisao);
create index on documento_aprovacoes (versao_id);
create index on documento_leituras (versao_id);

-- Quem pode mexer num documento: não é leitor e é o responsável, o autor ou cuida do setor.
create or replace function pode_editar_documento(p_doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select current_perfil() <> 'leitor' and exists (
    select 1 from documentos d
     where d.id = p_doc and d.empresa_id = current_empresa_id()
       and (d.responsavel_id = auth.uid() or d.criado_por = auth.uid() or pode_editar_setor(d.setor_id)))
$$;
create or replace function aprova_versao(p_versao uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from documento_aprovacoes a
                  where a.versao_id = p_versao and a.aprovador_id = auth.uid() and a.empresa_id = current_empresa_id())
$$;

-- Carimbos: autor = quem está logado; atualizado_em automático.
create or replace function trg_documentos_carimbo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := coalesce(auth.uid(), new.criado_por);
    new.codigo := upper(new.codigo);
  else
    new.criado_por := old.criado_por;
    new.codigo := upper(new.codigo);
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger documentos_carimbo before insert or update on documentos
  for each row execute function trg_documentos_carimbo();

-- Todo documento nasce com a Rev. 00 em rascunho.
create or replace function trg_documentos_primeira_versao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into documento_versoes (empresa_id, documento_id, numero, criado_por)
  values (new.empresa_id, new.id, 0, new.criado_por);
  return null;
end $$;
create trigger documentos_primeira_versao after insert on documentos
  for each row execute function trg_documentos_primeira_versao();

-- Versões: anexo sempre dentro da pasta da empresa e do documento; carimbo de edição.
create or replace function trg_versoes_carimbo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.arquivo_caminho is not null
     and new.arquivo_caminho not like new.empresa_id::text || '/' || new.documento_id::text || '/%' then
    raise exception 'REFERENCIA_INVALIDA:arquivo_caminho' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then new.documento_id := old.documento_id; new.numero := old.numero; new.criado_por := old.criado_por; end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger versoes_carimbo before insert or update on documento_versoes
  for each row execute function trg_versoes_carimbo();

-- RLS ------------------------------------------------------------------
alter table documentos enable row level security;            alter table documentos force row level security;
alter table documento_versoes enable row level security;     alter table documento_versoes force row level security;
alter table documento_aprovacoes enable row level security;  alter table documento_aprovacoes force row level security;
alter table documento_leituras enable row level security;    alter table documento_leituras force row level security;

create policy doc_select on documentos for select using (empresa_id = current_empresa_id());
create policy doc_insert on documentos for insert
  with check (empresa_id = current_empresa_id() and current_perfil() <> 'leitor');
create policy doc_update on documentos for update
  using (empresa_id = current_empresa_id() and pode_editar_documento(id))
  with check (empresa_id = current_empresa_id());
-- Apagar só o Administrador (o normal é tornar obsoleto, que preserva o histórico).
create policy doc_delete on documentos for delete using (empresa_id = current_empresa_id() and is_admin());

-- Versão publicada (ou obsoleta) todo mundo da empresa lê; rascunhos só quem edita ou aprova.
create policy ver_select on documento_versoes for select
  using (empresa_id = current_empresa_id()
         and (status in ('aprovada','obsoleta') or pode_editar_documento(documento_id) or aprova_versao(id)));
create policy ver_update on documento_versoes for update
  using (empresa_id = current_empresa_id() and status in ('rascunho','reprovada') and pode_editar_documento(documento_id))
  with check (empresa_id = current_empresa_id() and status in ('rascunho','reprovada'));

create policy apr_select on documento_aprovacoes for select
  using (empresa_id = current_empresa_id()
         and exists (select 1 from documento_versoes v where v.id = versao_id));  -- herda a visibilidade da versão

create policy lei_select on documento_leituras for select using (empresa_id = current_empresa_id());
create policy lei_insert on documento_leituras for insert
  with check (empresa_id = current_empresa_id() and usuario_id = auth.uid()
              and exists (select 1 from documento_versoes v where v.id = versao_id and v.status = 'aprovada'));

create trigger ref_documentos before insert or update on documentos for each row
  execute function trg_referencias_mesmo_dono('setor_id:setores', 'responsavel_id:usuarios');
create trigger ref_documento_leituras before insert or update on documento_leituras for each row
  execute function trg_referencias_mesmo_dono('versao_id:documento_versoes');
create trigger auditoria after insert or update or delete on documentos           for each row execute function trg_auditoria();
create trigger auditoria after insert or update or delete on documento_versoes    for each row execute function trg_auditoria();
create trigger auditoria after insert or update or delete on documento_aprovacoes for each row execute function trg_auditoria();
create trigger auditoria after insert or update or delete on documento_leituras   for each row execute function trg_auditoria();

-- Colunas que a API pode escrever (status e vínculos só pelas funções doc_*).
revoke all on documentos, documento_versoes, documento_aprovacoes, documento_leituras from anon, authenticated;
grant select on documentos, documento_versoes, documento_aprovacoes, documento_leituras to authenticated;
grant insert (id, codigo, titulo, tipo, setor_id, responsavel_id, periodicidade_meses) on documentos to authenticated;
grant update (codigo, titulo, tipo, setor_id, responsavel_id, periodicidade_meses) on documentos to authenticated;
grant delete on documentos to authenticated;
grant update (conteudo, resumo_alteracao, arquivo_caminho, arquivo_nome) on documento_versoes to authenticated;
grant insert (versao_id) on documento_leituras to authenticated;

-- Fluxo -----------------------------------------------------------------
-- Envia a versão para revisão (opcional) e aprovação. Quem envia não pode aprovar.
create or replace function doc_enviar_aprovacao(p_versao uuid, p_revisores uuid[], p_aprovadores uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare v documento_versoes; v_doc documentos; v_u uuid;
begin
  select * into v from documento_versoes where id = p_versao and empresa_id = current_empresa_id() for update;
  if v.id is null or not pode_editar_documento(v.documento_id) then
    raise exception 'Sem permissão para enviar este documento.' using errcode = '42501';
  end if;
  select * into v_doc from documentos where id = v.documento_id;
  if v_doc.status = 'obsoleto' then raise exception 'Documento obsoleto não recebe revisões.'; end if;
  if v.status not in ('rascunho','reprovada') then raise exception 'Esta versão já foi enviada.'; end if;
  if char_length(trim(v.conteudo)) = 0 and v.arquivo_caminho is null then
    raise exception 'Escreva o conteúdo ou anexe o arquivo antes de enviar.';
  end if;
  p_revisores := coalesce(p_revisores, '{}'); p_aprovadores := coalesce(p_aprovadores, '{}');
  if cardinality(p_aprovadores) not between 1 and 10 or cardinality(p_revisores) > 10 then
    raise exception 'Escolha de 1 a 10 aprovadores (e até 10 revisores).';
  end if;
  if auth.uid() = any(p_aprovadores) then
    raise exception 'Quem envia não pode aprovar a própria versão. Escolha outra pessoa.';
  end if;
  foreach v_u in array p_revisores || p_aprovadores loop
    if not exists (select 1 from usuarios where id = v_u and empresa_id = v.empresa_id and ativo and perfil <> 'leitor') then
      raise exception 'REFERENCIA_INVALIDA:aprovador' using errcode = '42501';
    end if;
  end loop;

  update documento_versoes set status = 'em_aprovacao', rodada = v.rodada + 1, enviado_em = now() where id = v.id;
  insert into documento_aprovacoes (empresa_id, versao_id, rodada, etapa, aprovador_id)
    select v.empresa_id, v.id, v.rodada + 1, 'revisao', u from unnest(p_revisores) u group by u
    union all
    select v.empresa_id, v.id, v.rodada + 1, 'aprovacao', u from unnest(p_aprovadores) u group by u;
end $$;

-- Recolhe o envio (volta a rascunho) enquanto ninguém decidiu tudo.
create or replace function doc_cancelar_envio(p_versao uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v documento_versoes;
begin
  select * into v from documento_versoes where id = p_versao and empresa_id = current_empresa_id() for update;
  if v.id is null or not pode_editar_documento(v.documento_id) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if v.status <> 'em_aprovacao' then raise exception 'Esta versão não está em aprovação.'; end if;
  update documento_aprovacoes set decisao = 'cancelado', decidido_em = now()
   where versao_id = v.id and rodada = v.rodada and decisao = 'pendente';
  update documento_versoes set status = 'rascunho' where id = v.id;
end $$;

-- Decide uma aprovação. Revisores primeiro; depois aprovadores. Reprovar exige comentário.
-- Quando o último aprova, a versão é publicada e a anterior fica obsoleta.
create or replace function doc_decidir(p_aprovacao uuid, p_aprovar boolean, p_comentario text default null)
returns text language plpgsql security definer set search_path = public as $$
declare a documento_aprovacoes; v documento_versoes; v_doc documentos;
begin
  select * into a from documento_aprovacoes
   where id = p_aprovacao and aprovador_id = auth.uid() and empresa_id = current_empresa_id() for update;
  if a.id is null then raise exception 'Esta aprovação não é sua.' using errcode = '42501'; end if;
  select * into v from documento_versoes where id = a.versao_id for update;
  if a.decisao <> 'pendente' or v.status <> 'em_aprovacao' or a.rodada <> v.rodada then
    raise exception 'Esta aprovação já foi encerrada.';
  end if;
  if a.etapa = 'aprovacao' and exists (select 1 from documento_aprovacoes
       where versao_id = v.id and rodada = v.rodada and etapa = 'revisao' and decisao = 'pendente') then
    raise exception 'Aguarde a etapa de revisão terminar.';
  end if;
  if not p_aprovar and char_length(trim(coalesce(p_comentario, ''))) = 0 then
    raise exception 'Explique o motivo da reprovação.';
  end if;

  update documento_aprovacoes set decisao = case when p_aprovar then 'aprovado' else 'reprovado' end,
         comentario = left(nullif(trim(p_comentario), ''), 2000), decidido_em = now()
   where id = a.id;

  if not p_aprovar then
    update documento_aprovacoes set decisao = 'cancelado', decidido_em = now()
     where versao_id = v.id and rodada = v.rodada and decisao = 'pendente';
    update documento_versoes set status = 'reprovada' where id = v.id;
    return 'reprovada';
  end if;

  if exists (select 1 from documento_aprovacoes where versao_id = v.id and rodada = v.rodada and decisao = 'pendente') then
    return 'em_aprovacao';
  end if;

  select * into v_doc from documentos where id = v.documento_id for update;
  update documento_versoes set status = 'obsoleta' where documento_id = v.documento_id and status = 'aprovada';
  update documento_versoes set status = 'aprovada', publicado_em = now() where id = v.id;
  update documentos set status = 'vigente', versao_vigente_id = v.id,
         proxima_revisao = (current_date + make_interval(months => v_doc.periodicidade_meses))::date
   where id = v_doc.id;
  return 'aprovada';
end $$;

-- Abre a próxima revisão (Rev. N+1) a partir da vigente.
create or replace function doc_nova_revisao(p_documento uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_doc documentos; v_vig documento_versoes; v_id uuid;
begin
  select * into v_doc from documentos where id = p_documento and empresa_id = current_empresa_id() for update;
  if v_doc.id is null or not pode_editar_documento(v_doc.id) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  if v_doc.status <> 'vigente' then raise exception 'Só documentos vigentes abrem nova revisão.'; end if;
  if exists (select 1 from documento_versoes where documento_id = v_doc.id and status in ('rascunho','em_aprovacao','reprovada')) then
    raise exception 'Já existe uma revisão em andamento.';
  end if;
  select * into v_vig from documento_versoes where id = v_doc.versao_vigente_id;
  insert into documento_versoes (empresa_id, documento_id, numero, conteudo, arquivo_caminho, arquivo_nome, criado_por)
  values (v_doc.empresa_id, v_doc.id, (select max(numero) + 1 from documento_versoes where documento_id = v_doc.id),
          coalesce(v_vig.conteudo, ''), v_vig.arquivo_caminho, v_vig.arquivo_nome, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Retira o documento de uso (mantém todo o histórico).
create or replace function doc_tornar_obsoleto(p_documento uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_doc documentos;
begin
  select * into v_doc from documentos where id = p_documento and empresa_id = current_empresa_id() for update;
  if v_doc.id is null or not pode_editar_documento(v_doc.id) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  update documento_aprovacoes a set decisao = 'cancelado', decidido_em = now()
    from documento_versoes v where a.versao_id = v.id and v.documento_id = v_doc.id and a.decisao = 'pendente';
  update documento_versoes set status = 'obsoleta' where documento_id = v_doc.id and status in ('aprovada','em_aprovacao');
  update documentos set status = 'obsoleto', proxima_revisao = null where id = v_doc.id;
end $$;

revoke execute on function setor_e_descendentes(uuid), pode_editar_documento(uuid), aprova_versao(uuid),
  doc_enviar_aprovacao(uuid, uuid[], uuid[]), doc_cancelar_envio(uuid), doc_decidir(uuid, boolean, text),
  doc_nova_revisao(uuid), doc_tornar_obsoleto(uuid) from public, anon;
grant execute on function pode_editar_documento(uuid), aprova_versao(uuid),
  doc_enviar_aprovacao(uuid, uuid[], uuid[]), doc_cancelar_envio(uuid), doc_decidir(uuid, boolean, text),
  doc_nova_revisao(uuid), doc_tornar_obsoleto(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Anexos no Storage (bucket privado "documentos")
--  Caminho: <empresa>/<documento>/<arquivo>. Só lê quem enxerga a versão que usa o
--  arquivo (herda a RLS acima); só envia quem edita o documento; nada se apaga.
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;  -- banco sem Storage (testes locais)
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('documentos', 'documentos', false, 20971520, array[
    'application/pdf', 'image/png', 'image/jpeg',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
  on conflict (id) do nothing;
  execute $p$create policy documentos_ler on storage.objects for select to authenticated
    using (bucket_id = 'documentos' and exists (
      select 1 from public.documento_versoes v where v.arquivo_caminho = storage.objects.name))$p$;
  execute $p$create policy documentos_enviar on storage.objects for insert to authenticated
    with check (bucket_id = 'documentos'
      and (storage.foldername(name))[1] = public.current_empresa_id()::text
      and public.pode_editar_documento(((storage.foldername(name))[2])::uuid))$p$;
end $$;
