-- Testes de RLS (pgTAP). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(7);

-- ---------- Cenário: duas empresas ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@a.com'),
  ('00000000-0000-0000-0000-00000000000b', 'membro1@a.com'),
  ('00000000-0000-0000-0000-00000000000c', 'membro2@a.com'),
  ('00000000-0000-0000-0000-00000000000d', 'admin@b.com');

insert into empresas (id, nome) values
  ('10000000-0000-0000-0000-00000000000a', 'Empresa A'),
  ('10000000-0000-0000-0000-00000000000b', 'Empresa B');

insert into usuarios (id, empresa_id, nome, email, perfil) values
  ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Admin A', 'admin@a.com', 'admin'),
  ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000a', 'Membro 1', 'membro1@a.com', 'membro'),
  ('00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000a', 'Membro 2', 'membro2@a.com', 'membro'),
  ('00000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-00000000000b', 'Admin B', 'admin@b.com', 'admin');

insert into iniciativas (id, empresa_id, tipo, codigo, nome) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'plano', '1', 'Plano A');

insert into acoes (id, empresa_id, iniciativa_id, o_que, responsavel_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a',
   '20000000-0000-0000-0000-00000000000a', 'Ação do Membro 1', '00000000-0000-0000-0000-00000000000b');

insert into notas (usuario_id, titulo) values ('00000000-0000-0000-0000-00000000000b', 'Nota privada do Membro 1');

-- Helper para "logar" como um usuário
create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;

-- 1) Membro 2 não edita ação de outro
select pg_temp.logar('00000000-0000-0000-0000-00000000000c');
update acoes set pct_conclusao = 50 where id = '30000000-0000-0000-0000-000000000001';
select is((select pct_conclusao from acoes where id = '30000000-0000-0000-0000-000000000001'), 0,
  'Membro não edita ação de outro');

-- 2) Membro 1 edita a própria ação
select pg_temp.logar('00000000-0000-0000-0000-00000000000b');
update acoes set pct_conclusao = 40 where id = '30000000-0000-0000-0000-000000000001';
select is((select pct_conclusao from acoes where id = '30000000-0000-0000-0000-000000000001'), 40,
  'Membro edita a ação em que é responsável');

-- 3) Membro não cria plano
select throws_ok($$ insert into iniciativas (tipo, codigo, nome) values ('plano','2','X') $$,
  '42501', null, 'Membro não cria plano');

-- 4) Usuário não vê dados de outra empresa
select pg_temp.logar('00000000-0000-0000-0000-00000000000d');
select is((select count(*)::int from iniciativas), 0, 'Admin B não vê planos da Empresa A');
select is((select count(*)::int from usuarios), 1, 'Admin B só vê usuários da própria empresa');

-- 5) Ninguém vê o Meu espaço de outra pessoa — nem o Administrador
select pg_temp.logar('00000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from notas), 0, 'Admin A não vê as notas do Membro 1');
select pg_temp.logar('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from notas), 1, 'Membro 1 vê as próprias notas');

select * from finish();
rollback;
