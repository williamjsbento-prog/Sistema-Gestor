-- Testes de 0006 (login por empresa). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ana@a.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'ana@outra.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'bia@b.com'),
  ('00000000-0000-0000-0000-0000000000c1', 'novo@c.com');
insert into empresas (id, nome) values
  ('10000000-0000-0000-0000-00000000000a', 'Ação & Cia'), ('10000000-0000-0000-0000-00000000000b', 'Empresa B');
insert into usuarios (id, empresa_id, nome, email, perfil) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Ana', 'ana@a.com', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Ana 2', 'ana@outra.com', 'membro'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Bia', 'bia@b.com', 'admin');

select is((select codigo from empresas where id = '10000000-0000-0000-0000-00000000000a'), 'acao-cia', 'Código da empresa nasce do nome, sem acentos');
select is((select login from usuarios where id = '00000000-0000-0000-0000-0000000000a2'), 'ana2', 'Login padrão não se repete na empresa');
select is(email_para_login('ACAO-CIA', 'ana'), 'ana@a.com', 'Resolve e-mail por empresa + usuário');
select is(email_para_login('empresa-b', 'ana'), null, 'Usuário de outra empresa não é encontrado');

create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;

set local role anon;
select throws_ok($$ select email_para_login('acao-cia', 'ana') $$, '42501', null, 'Navegador sem login não resolve e-mail');
set local role authenticated;
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select email_para_login('acao-cia', 'ana') $$, '42501', null, 'Usuário logado também não resolve e-mail');
select ok(confere_empresa('acao-cia'), 'Confere a própria empresa');
select ok(not confere_empresa('empresa-b'), 'Senha certa em outra empresa não passa');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$ update usuarios set login = 'chefe' where id = '00000000-0000-0000-0000-0000000000a2' $$, 'P0001', null,
  'Membro não troca o próprio login');

select pg_temp.logar('00000000-0000-0000-0000-0000000000c1');
select lives_ok($$ select criar_empresa('Nova', 'Carla', 'nova-sa', 'carla') $$, 'Cadastro de empresa com código e login');
select throws_ok($$ select criar_empresa('Outra', 'X', 'nova-sa', 'x') $$, 'P0001', null, 'Mesmo usuário não cria segunda empresa');

select * from finish();
rollback;
