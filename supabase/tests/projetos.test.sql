-- Testes de 0005 (projetos ↔ objetivos). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@a.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'membro@a.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'admin@b.com');
insert into empresas (id, nome) values
  ('10000000-0000-0000-0000-00000000000a', 'Empresa A'), ('10000000-0000-0000-0000-00000000000b', 'Empresa B');
insert into usuarios (id, empresa_id, nome, email, perfil) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Admin A', 'admin@a.com', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Membro A', 'membro@a.com', 'membro'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Admin B', 'admin@b.com', 'admin');
insert into perspectivas (id, empresa_id, nome, ordem) values
  ('30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Clientes', 1),
  ('30000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'Clientes', 1);
insert into objetivos (id, empresa_id, perspectiva_id, titulo) values
  ('40000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 'Fidelizar'),
  ('40000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'Crescer');
insert into iniciativas (id, empresa_id, tipo, codigo, nome) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'projeto', 'P001', 'Projeto A'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'projeto', 'P001', 'Projeto B');
insert into iniciativa_objetivos (empresa_id, iniciativa_id, objetivo_id) values
  ('10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-00000000000b');

create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$ insert into iniciativa_objetivos (iniciativa_id, objetivo_id)
  values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a') $$, 'Admin liga projeto a objetivo');
select is((select count(*)::int from iniciativa_objetivos), 1, 'Não vê vínculos de outra empresa');
select throws_ok($$ insert into iniciativa_objetivos (iniciativa_id, objetivo_id)
  values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000b') $$, '42501', null,
  'Não liga a objetivo de outra empresa (IDOR)');
select throws_ok($$ update iniciativa_objetivos set objetivo_id = objetivo_id $$, '42501', null, 'Vínculo não é alterável, só criado/apagado');
select lives_ok($$ update iniciativas set inicio = '2027-01-01', fim = '2027-06-30', resultado_esperado = 'X', arquivado = true
  where id = '20000000-0000-0000-0000-00000000000a' $$, 'Colunas novas do projeto são editáveis');
select throws_ok($$ update iniciativas set fim = '2026-01-01' where id = '20000000-0000-0000-0000-00000000000a' $$, '23514', null,
  'Término não pode ser antes do início');
select is((select count(*)::int from auditoria where tabela = 'iniciativa_objetivos'), 1, 'Admin vê na auditoria só o vínculo da própria empresa');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
delete from iniciativa_objetivos;
reset role;
select is((select count(*)::int from iniciativa_objetivos where iniciativa_id = '20000000-0000-0000-0000-00000000000a'), 1,
  'Membro não desfaz vínculo (RLS)');
select is((select count(*)::int from auditoria where tabela = 'iniciativa_objetivos' and operacao = 'INSERT'), 2,
  'Vínculos entram na auditoria');

select * from finish();
rollback;
