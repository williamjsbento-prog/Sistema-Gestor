-- Testes de 0007 (Estúdio Kaizen). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@a.com'), ('00000000-0000-0000-0000-0000000000a2', 'membro@a.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'leitor@a.com'), ('00000000-0000-0000-0000-0000000000b1', 'admin@b.com');
insert into empresas (id, nome, plano) values
  ('10000000-0000-0000-0000-00000000000a', 'Empresa A', 'profissional'), ('10000000-0000-0000-0000-00000000000b', 'Empresa B', 'essencial');
insert into usuarios (id, empresa_id, nome, email, perfil) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Admin A', 'admin@a.com', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Membro A', 'membro@a.com', 'membro'),
  ('00000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'Leitor A', 'leitor@a.com', 'leitor'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Admin B', 'admin@b.com', 'admin');
insert into ferramentas (id, empresa_id, tipo, titulo, criado_por) values
  ('70000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'ishikawa', 'Da empresa B', '00000000-0000-0000-0000-0000000000b1');
insert into kpis (id, empresa_id, nome) values ('80000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'KPI B');

create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
select lives_ok($$ insert into ferramentas (id, tipo, titulo, dados) values
  ('70000000-0000-0000-0000-00000000000a', 'cinco_porques', 'Atraso nas entregas', '{"problema":"x"}') $$, 'Membro cria análise');
select is((select criado_por from ferramentas where id = '70000000-0000-0000-0000-00000000000a'),
  '00000000-0000-0000-0000-0000000000a2'::uuid, 'Autor é quem está logado');
select is((select count(*)::int from ferramentas), 1, 'Não vê análises de outra empresa');
select throws_ok($$ insert into ferramentas (tipo, titulo, kpi_id) values ('ishikawa', 'X', '80000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'Não liga a KPI de outra empresa (IDOR)');
select throws_ok($$ insert into ferramentas (tipo, titulo, dados) values ('ishikawa', 'X', '[1,2]') $$, '23514', null, 'Dados precisam ser um objeto JSON');
select throws_ok($$ update ferramentas set criado_por = '00000000-0000-0000-0000-0000000000a1' $$, '42501', null, 'Autor não é editável');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a3');
select throws_ok($$ insert into ferramentas (tipo, titulo) values ('ishikawa', 'X') $$, '42501', null, 'Leitor não cria');
update ferramentas set titulo = 'hackeado';

select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select is((select titulo from ferramentas where id = '70000000-0000-0000-0000-00000000000a'), 'Atraso nas entregas', 'Leitor não altera (RLS)');
select lives_ok($$ update ferramentas set titulo = 'Revisado pelo admin' where id = '70000000-0000-0000-0000-00000000000a' $$, 'Admin edita análise de outro');

select * from finish();
rollback;
