-- =====================================================================
-- 0006 — Login por EMPRESA + USUÁRIO + SENHA
--  * Toda empresa tem um código único (ex.: "acme"), digitado no login.
--  * Todo usuário tem um nome de usuário (login) único DENTRO da empresa.
--  * O login confere se a pessoa é mesmo daquela empresa: um usuário de outra
--    empresa com a senha certa NÃO entra (o isolamento dos dados continua na RLS).
-- =====================================================================

-- ---------- 1. Funções de apoio ----------
-- Texto → código só com a-z, 0-9 e hífen (sem acentos).
create or replace function slug(p text, p_max int default 30) returns text
language sql immutable as $$
  select left(trim(both '-' from regexp_replace(
    translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '[^a-z0-9]+', '-', 'g')), p_max)
$$;

create or replace function codigo_empresa_livre(p_base text) returns text
language plpgsql security definer set search_path = public as $$
declare base text := coalesce(nullif(slug(p_base, 26), ''), 'empresa'); c text := base; n int := 1;
begin
  if length(base) < 3 then base := base || '-co'; c := base; end if;
  while exists (select 1 from empresas where codigo = c) loop n := n + 1; c := base || '-' || n; end loop;
  return c;
end $$;

create or replace function login_livre(p_empresa uuid, p_base text) returns text
language plpgsql security definer set search_path = public as $$
declare base text := left(regexp_replace(lower(split_part(coalesce(p_base, ''), '@', 1)), '[^a-z0-9._-]+', '', 'g'), 36);
        c text; n int := 1;
begin
  if length(base) < 2 then base := 'usuario'; end if;
  base := regexp_replace(base, '^[._-]+', '');
  c := base;
  while exists (select 1 from usuarios where empresa_id = p_empresa and login = c) loop n := n + 1; c := base || n; end loop;
  return c;
end $$;

-- ---------- 2. Colunas ----------
alter table empresas add column codigo text;
update empresas set codigo = codigo_empresa_livre(nome) where codigo is null;
alter table empresas alter column codigo set not null;
alter table empresas add constraint empresas_codigo_formato check (codigo ~ '^[a-z0-9][a-z0-9-]{2,29}$');
create unique index empresas_codigo_unico on empresas (codigo);

create or replace function trg_codigo_padrao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.codigo is null or new.codigo = '' then new.codigo := codigo_empresa_livre(new.nome); end if;
  new.codigo := lower(new.codigo);
  return new;
end $$;
create trigger empresas_codigo_padrao before insert or update of codigo on empresas
  for each row execute function trg_codigo_padrao();

alter table usuarios add column login text;
do $$ declare u record; begin
  for u in select id, empresa_id, email from usuarios order by empresa_id loop
    update usuarios set login = login_livre(u.empresa_id, u.email) where id = u.id;
  end loop;
end $$;
alter table usuarios alter column login set not null;
alter table usuarios add constraint usuarios_login_formato check (login ~ '^[a-z0-9][a-z0-9._-]{1,39}$');
create unique index usuarios_login_unico on usuarios (empresa_id, login);

-- Login padrão = parte do e-mail antes do @ (sem repetir dentro da empresa).
create or replace function trg_login_padrao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.login is null or new.login = '' then new.login := login_livre(new.empresa_id, coalesce(new.email, new.nome)); end if;
  new.login := lower(new.login);
  return new;
end $$;
create trigger usuarios_login_padrao before insert or update of login on usuarios
  for each row execute function trg_login_padrao();

-- Só o Administrador troca o login de alguém (nem a própria pessoa).
create or replace function trg_usuarios_protege() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() then
    if new.perfil is distinct from old.perfil or new.setor_id is distinct from old.setor_id
       or new.empresa_id is distinct from old.empresa_id or new.ativo is distinct from old.ativo
       or new.login is distinct from old.login then
      raise exception 'Somente o Administrador altera perfil, setor, usuário ou situação.';
    end if;
  end if;
  if new.empresa_id is distinct from old.empresa_id then
    raise exception 'Não é possível trocar a empresa de um usuário.';
  end if;
  return new;
end $$;

grant update (codigo) on empresas to authenticated;
grant update (login)  on usuarios to authenticated;

-- ---------- 3. Criar conta da empresa: agora com código e login ----------
drop function criar_empresa(text, text);
create or replace function criar_empresa(p_nome_empresa text, p_nome_usuario text, p_codigo text default null, p_login text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_empresa uuid; v_email text; v_codigo text;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro.'; end if;
  if exists (select 1 from usuarios where id = auth.uid()) then
    raise exception 'Este usuário já pertence a uma empresa.';
  end if;
  select email into v_email from auth.users where id = auth.uid();

  v_codigo := nullif(slug(p_codigo), '');
  if v_codigo is not null and exists (select 1 from empresas where codigo = v_codigo) then
    raise exception 'Este código de empresa já está em uso. Escolha outro.';
  end if;
  v_codigo := coalesce(v_codigo, codigo_empresa_livre(p_nome_empresa));

  insert into empresas (nome, codigo) values (p_nome_empresa, v_codigo) returning id into v_empresa;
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

-- ---------- 4. Conferência do login ----------
-- Depois de entrar com e-mail e senha: a pessoa é desta empresa? (senão o app sai na hora)
create or replace function confere_empresa(p_codigo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios u join empresas e on e.id = u.empresa_id
                  where u.id = auth.uid() and u.ativo and e.codigo = lower(trim(p_codigo)))
$$;

-- Login por NOME DE USUÁRIO: só a Edge Function "entrar" (service_role) resolve o e-mail.
-- Nunca exposta ao navegador: revelaria e-mails a quem soubesse empresa + usuário.
create or replace function email_para_login(p_codigo text, p_login text) returns text
language sql stable security definer set search_path = public as $$
  select u.email from usuarios u join empresas e on e.id = u.empresa_id
   where e.codigo = lower(trim(p_codigo)) and u.login = lower(trim(p_login)) and u.ativo and not u.exemplo
$$;

-- Freio de força bruta da Edge Function (por usuário e por IP): 10 tentativas / 15 min.
create table tentativas_login (chave text not null, em timestamptz not null default now());
create index on tentativas_login (chave, em);
alter table tentativas_login enable row level security;
alter table tentativas_login force row level security;   -- sem política: ninguém pela API
revoke all on tentativas_login from anon, authenticated;

create or replace function registrar_tentativa_login(p_chave text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from tentativas_login where em < now() - interval '1 day';
  if (select count(*) from tentativas_login where chave = p_chave and em > now() - interval '15 minutes') >= 10 then
    return false;
  end if;
  insert into tentativas_login (chave) values (left(p_chave, 200));
  return true;
end $$;

-- ---------- 5. Privilégios ----------
revoke execute on function slug(text, int), codigo_empresa_livre(text), login_livre(uuid, text),
  confere_empresa(text), email_para_login(text, text), registrar_tentativa_login(text),
  criar_empresa(text, text, text, text) from public, anon, authenticated;
grant execute on function criar_empresa(text, text, text, text), confere_empresa(text) to authenticated;
grant execute on function email_para_login(text, text), registrar_tentativa_login(text) to service_role;
