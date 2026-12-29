-- Testes de 0013 (cronograma). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@a.com'), ('00000000-0000-0000-0000-0000000000a2', 'membro@a.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'admin@b.com');
insert into empresas (id, nome, plano) values
  ('10000000-0000-0000-0000-00000000000a', 'Empresa A', 'profissional'), ('10000000-0000-0000-0000-00000000000b', 'Empresa B', 'profissional');
insert into usuarios (id, empresa_id, nome, email, perfil) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Admin A', 'admin@a.com', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Membro A', 'membro@a.com', 'membro'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Admin B', 'admin@b.com', 'admin');
insert into iniciativas (id, empresa_id, codigo, nome, tipo) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'P001', 'Projeto A1', 'projeto'),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'P002', 'Projeto A2', 'projeto'),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'P001', 'Projeto B', 'projeto');
insert into acoes (id, empresa_id, iniciativa_id, o_que, responsavel_id) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a1', 'Fase 1', null),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a1', 'Tarefa 1.1', '00000000-0000-0000-0000-0000000000a2'),
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a1', 'Tarefa 1.2', null),
  ('40000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a2', 'De outro projeto', null),
  ('40000000-0000-0000-0000-0000000000bb', '10000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-0000000000b1', 'Da empresa B', null);

create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');

select lives_ok($$ update acoes set pai_id = '40000000-0000-0000-0000-000000000001' where id in
  ('40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003') $$, 'Admin cria subtarefas');
select throws_ok($$ update acoes set pai_id = '40000000-0000-0000-0000-000000000002' where id = '40000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'Sem ciclo de tarefa-mãe');
select throws_ok($$ update acoes set pai_id = '40000000-0000-0000-0000-000000000009' where id = '40000000-0000-0000-0000-000000000003' $$,
  '23514', null, 'Tarefa-mãe de outro projeto não');
select lives_ok($$ insert into acao_dependencias (acao_id, antecessora_id, tipo, defasagem_dias) values
  ('40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002', 'TI', 2) $$, 'Liga antecessora');
select throws_ok($$ insert into acao_dependencias (acao_id, antecessora_id) values
  ('40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003') $$, '23514', null, 'Sem ciclo de dependência');
select throws_ok($$ insert into acao_dependencias (acao_id, antecessora_id) values
  ('40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-0000000000bb') $$, '23514', null, 'Não liga tarefa de outra empresa');
select throws_ok($$ insert into acao_dependencias (acao_id, antecessora_id) values
  ('40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000009') $$, '23514', null, 'Não liga tarefa de outro projeto');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$ update acoes set pai_id = null where id = '40000000-0000-0000-0000-000000000002' $$, 'P0001', null, 'Membro não mexe na estrutura');
delete from acao_dependencias;
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from acao_dependencias), 1, 'Membro não apaga dependências');

select * from finish();
rollback;
