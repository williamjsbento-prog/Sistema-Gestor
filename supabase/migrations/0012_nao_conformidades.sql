-- =====================================================================
-- 0012 — Não Conformidades (NC)
--  Registro rápido (o quê, onde, gravidade, contenção, foto) por qualquer
--  pessoa que não seja leitor; tratamento (responsável, prazo, causa,
--  análise do Estúdio Kaizen, plano de ação) e verificação de eficácia.
--  Número sequencial por empresa e ano (NC-2027-001), dado pelo banco.
-- =====================================================================
create table nao_conformidades (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  ano              int not null default extract(year from now())::int,
  numero           int not null default 0,
  descricao        text not null check (char_length(descricao) between 3 and 4000),
  data_ocorrencia  date not null default current_date,
  local            text check (char_length(local) <= 200),
  setor_id         uuid references setores(id) on delete set null,
  origem           text not null default 'processo'
                   check (origem in ('processo','produto','cliente','fornecedor','auditoria','seguranca','ambiental','outro')),
  gravidade        text not null default 'media' check (gravidade in ('baixa','media','alta')),
  acao_imediata    text check (char_length(acao_imediata) <= 4000),
  foto_caminho     text check (char_length(foto_caminho) <= 300),
  foto_nome        text check (char_length(foto_nome) <= 200),
  custo            numeric(14,2) check (custo >= 0),
  status           text not null default 'aberta'
                   check (status in ('aberta','em_tratamento','verificacao','encerrada','cancelada')),
  responsavel_id   uuid references usuarios(id) on delete set null,
  prazo            date,
  causa            text check (char_length(causa) <= 4000),
  ferramenta_id    uuid references ferramentas(id) on delete set null,
  iniciativa_id    uuid references iniciativas(id) on delete set null,
  eficaz           boolean,
  verificacao      text check (char_length(verificacao) <= 4000),
  motivo_cancelamento text check (char_length(motivo_cancelamento) <= 2000),
  registrado_por   uuid references usuarios(id) on delete set null,
  encerrada_por    uuid references usuarios(id) on delete set null,
  encerrada_em     timestamptz,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  exemplo          boolean not null default false,
  unique (empresa_id, ano, numero)
);
create index on nao_conformidades (empresa_id, status);
create index on nao_conformidades (empresa_id, setor_id);

-- Número, autor e carimbos vêm do banco; encerrar/cancelar tem regras.
create or replace function trg_nc_carimbo() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_pode boolean;
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('nc:' || new.empresa_id::text));
    new.ano := extract(year from new.data_ocorrencia)::int;
    select coalesce(max(numero), 0) + 1 into new.numero
      from nao_conformidades where empresa_id = new.empresa_id and ano = new.ano;
    if auth.uid() is not null then new.registrado_por := auth.uid(); end if;
    new.status := 'aberta'; new.eficaz := null; new.encerrada_por := null; new.encerrada_em := null;
    new.criado_em := now();
  else
    new.ano := old.ano; new.numero := old.numero; new.registrado_por := old.registrado_por;
    new.criado_em := old.criado_em; new.empresa_id := old.empresa_id;
    if new.status is distinct from old.status then
      -- Encerrar, cancelar ou reabrir: quem cuida do setor ou o responsável pela NC.
      v_pode := coalesce(auth.uid() is null or pode_editar_setor(old.setor_id) or old.responsavel_id = auth.uid(), false);
      if (new.status in ('encerrada','cancelada') or old.status in ('encerrada','cancelada')) and not v_pode then
        raise exception 'Só o responsável pela NC ou o gestor do setor pode encerrar, cancelar ou reabrir.' using errcode = '42501';
      end if;
      if new.status = 'encerrada' and new.eficaz is null then
        raise exception 'Para encerrar, informe se a ação foi eficaz.' using errcode = '23514';
      end if;
      if new.status = 'cancelada' and coalesce(trim(new.motivo_cancelamento), '') = '' then
        raise exception 'Informe o motivo do cancelamento.' using errcode = '23514';
      end if;
      if new.status in ('encerrada','cancelada') then
        new.encerrada_em := now(); new.encerrada_por := auth.uid();
      else
        new.encerrada_em := null; new.encerrada_por := null;
      end if;
    else
      new.encerrada_em := old.encerrada_em; new.encerrada_por := old.encerrada_por;
    end if;
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger nc_carimbo before insert or update on nao_conformidades
  for each row execute function trg_nc_carimbo();

-- Quem pode mexer numa NC: quem cuida do setor, o responsável, ou quem
-- registrou enquanto ela ainda está aberta.
create or replace function pode_editar_nc(p_nc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from nao_conformidades n
     where n.id = p_nc and n.empresa_id = current_empresa_id() and current_perfil() <> 'leitor'
       and (pode_editar_setor(n.setor_id) or n.responsavel_id = auth.uid()
            or (n.registrado_por = auth.uid() and n.status = 'aberta')))
$$;

alter table nao_conformidades enable row level security;
alter table nao_conformidades force row level security;
create policy nc_select on nao_conformidades for select using (empresa_id = current_empresa_id());
create policy nc_insert on nao_conformidades for insert
  with check (empresa_id = current_empresa_id() and current_perfil() <> 'leitor');
create policy nc_update on nao_conformidades for update
  using (empresa_id = current_empresa_id() and current_perfil() <> 'leitor'
         and (pode_editar_setor(setor_id) or responsavel_id = auth.uid()
              or (registrado_por = auth.uid() and status = 'aberta')))
  with check (empresa_id = current_empresa_id() and current_perfil() <> 'leitor');
create policy nc_delete on nao_conformidades for delete
  using (empresa_id = current_empresa_id() and is_admin());

create trigger ref_nao_conformidades before insert or update on nao_conformidades for each row
  execute function trg_referencias_mesmo_dono('setor_id:setores', 'responsavel_id:usuarios',
    'ferramenta_id:ferramentas', 'iniciativa_id:iniciativas');
create trigger auditoria after insert or update or delete on nao_conformidades
  for each row execute function trg_auditoria();

revoke all on nao_conformidades from anon, authenticated;
grant select, delete on nao_conformidades to authenticated;
grant insert (id, descricao, data_ocorrencia, local, setor_id, origem, gravidade, acao_imediata,
              foto_caminho, foto_nome, custo, responsavel_id, prazo) on nao_conformidades to authenticated;
grant update (descricao, data_ocorrencia, local, setor_id, origem, gravidade, acao_imediata,
              foto_caminho, foto_nome, custo, status, responsavel_id, prazo, causa,
              ferramenta_id, iniciativa_id, eficaz, verificacao, motivo_cancelamento) on nao_conformidades to authenticated;
grant all on nao_conformidades to service_role;

revoke execute on function trg_nc_carimbo() from public, anon, authenticated;
revoke execute on function pode_editar_nc(uuid) from public, anon;
grant execute on function pode_editar_nc(uuid) to authenticated;

-- Fotos/evidências: bucket privado "evidencias", caminho <empresa>/<nc>/<arquivo>.
do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;  -- banco sem Storage (testes locais)
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('evidencias', 'evidencias', false, 10485760,
          array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
  on conflict (id) do nothing;
  execute $p$create policy evidencias_ler on storage.objects for select to authenticated
    using (bucket_id = 'evidencias' and exists (
      select 1 from public.nao_conformidades n where n.foto_caminho = storage.objects.name))$p$;
  execute $p$create policy evidencias_enviar on storage.objects for insert to authenticated
    with check (bucket_id = 'evidencias'
      and (storage.foldername(name))[1] = public.current_empresa_id()::text
      and public.pode_editar_nc(((storage.foldername(name))[2])::uuid))$p$;
end $$;
