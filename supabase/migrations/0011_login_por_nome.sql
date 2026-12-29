-- =====================================================================
-- 0011 — Login pelo NOME da empresa
--  A pessoa digita "Assistência Cidadão"; o sistema compara pela forma
--  normalizada do nome (sem acento, minúsculas, hífens) guardada em codigo.
--  codigo deixa de ser escolhido: é sempre derivado do nome, e dois clientes
--  não podem ter nomes que normalizem igual. Nenhuma lista de empresas é exposta.
-- =====================================================================

-- codigo acompanha o nome (no cadastro e quando o admin renomeia a empresa).
create or replace function trg_codigo_padrao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.codigo := slug(new.nome);
  if length(new.codigo) < 3 then
    raise exception 'Nome da empresa: use ao menos 3 letras ou números.' using errcode = '23514';
  end if;
  if exists (select 1 from empresas where codigo = new.codigo and id <> new.id) then
    raise exception 'Já existe uma empresa com esse nome. Use um nome diferente (ex.: com a cidade).' using errcode = '23505';
  end if;
  return new;
end $$;
drop trigger if exists empresas_codigo_padrao on empresas;
create trigger empresas_codigo_padrao before insert or update of nome, codigo on empresas
  for each row execute function trg_codigo_padrao();
revoke execute on function trg_codigo_padrao() from public, anon, authenticated;

-- Empresas já cadastradas passam a usar o próprio nome (quando não houver conflito).
update empresas e set codigo = slug(e.nome)
 where e.codigo <> slug(e.nome) and length(slug(e.nome)) >= 3
   and not exists (select 1 from empresas o where o.id <> e.id and o.codigo = slug(e.nome));

-- criar_empresa: o código vem do nome; mensagem clara para nome repetido.
create or replace function criar_empresa(p_nome_empresa text, p_nome_usuario text, p_codigo text default null, p_login text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_empresa uuid; v_email text; v_nome text := trim(p_nome_empresa);
begin
  if auth.uid() is null then raise exception 'Faça login primeiro.'; end if;
  if exists (select 1 from usuarios where id = auth.uid()) then
    raise exception 'Este usuário já pertence a uma empresa.';
  end if;
  select email into v_email from auth.users where id = auth.uid();

  insert into empresas (nome, codigo) values (v_nome, slug(v_nome)) returning id into v_empresa;
  insert into usuarios (id, empresa_id, nome, email, perfil, login)
    values (auth.uid(), v_empresa, p_nome_usuario, v_email, 'admin', nullif(lower(trim(p_login)), ''));
  insert into identidade (empresa_id) values (v_empresa);
  insert into perspectivas (empresa_id, nome, ordem, cor) values
    (v_empresa, 'Financeira', 1, '#3B5BDB'),
    (v_empresa, 'Clientes', 2, '#7048E8'),
    (v_empresa, 'Processos Internos', 3, '#1C7ED6'),
    (v_empresa, 'Aprendizado e Crescimento', 4, '#5F3DC4');
  return v_empresa;
end $$;
revoke execute on function criar_empresa(text, text, text, text) from public, anon;
grant execute on function criar_empresa(text, text, text, text) to authenticated;

-- O admin não edita codigo direto (segue o nome).
revoke update (codigo) on empresas from authenticated;
