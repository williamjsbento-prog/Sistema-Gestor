-- Testes de 0014 (Estúdio Kaizen colaborativo). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@a.com'), ('00000000-0000-0000-0000-0000000000a2', 'membro@a.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'leitor@a.com'), ('00000000-0000-0000-0000-0000000000b1', 'admin@b.com');
insert into empresas (id, nome, plano) values
  ('10000000-0000-0000-0000-00000000000a', 'Empresa A', 'profissional'), ('10000000-0000-0000-0000-00000000000b', 'Empresa B', 'profissional');
insert into usuarios (id, empresa_id, nome, email, perfil) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Admin A', 'admin@a.com', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Membro A', 'membro@a.com', 'membro'),
  ('00000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'Leitor A', 'leitor@a.com', 'leitor'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Admin B', 'admin@b.com', 'admin');
insert into kaizen_pastas (id, empresa_id, nome) values
  ('50000000-0000-0000-0000-0000000000bb', '10000000-0000-0000-0000-00000000000b', 'Pasta da B');

create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');

select lives_ok($$ insert into kaizen_pastas (id, nome) values ('50000000-0000-0000-0000-0000000000a1', 'Fragilidade no Atendimento') $$, 'Cria pasta');
select lives_ok($$ insert into ferramentas (id, tipo, titulo, pasta_id) values
  ('60000000-0000-0000-0000-000000000001', 'quadro', 'Quadro do atendimento', '50000000-0000-0000-0000-0000000000a1') $$, 'Cria quadro na pasta');
select throws_ok($$ insert into ferramentas (tipo, titulo, pasta_id) values ('canvas_dor', 'x', '50000000-0000-0000-0000-0000000000bb') $$,
  '42501', null, 'Pasta de outra empresa não');
select throws_ok($$ insert into ferramentas (tipo, titulo) values ('qualquer', 'x') $$, '23514', null, 'Tipo desconhecido não');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
update ferramentas set dados = '{"x":1}' where id = '60000000-0000-0000-0000-000000000001';
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select is((select dados from ferramentas where id = '60000000-0000-0000-0000-000000000001'), '{}'::jsonb, 'Sem sessão, membro não edita');
update ferramentas set sessao_aberta = true where id = '60000000-0000-0000-0000-000000000001';

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
update ferramentas set dados = '{"x":2}' where id = '60000000-0000-0000-0000-000000000001';
select is((select dados from ferramentas where id = '60000000-0000-0000-0000-000000000001'), '{"x":2}'::jsonb, 'Com sessão, membro edita o conteúdo');
select throws_ok($$ update ferramentas set titulo = 'Outro' where id = '60000000-0000-0000-0000-000000000001' $$, '42501', null, 'Na sessão não troca título');
select throws_ok($$ update ferramentas set sessao_aberta = false where id = '60000000-0000-0000-0000-000000000001' $$, '42501', null, 'Só o dono fecha a sessão');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a3');
update ferramentas set dados = '{"x":3}' where id = '60000000-0000-0000-0000-000000000001';
select is((select dados from ferramentas where id = '60000000-0000-0000-0000-000000000001'), '{"x":2}'::jsonb, 'Leitor não edita nem com sessão');

select pg_temp.logar('00000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from kaizen_pastas where empresa_id = '10000000-0000-0000-0000-00000000000a'), 0, 'Outra empresa não vê as pastas');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
delete from kaizen_pastas where id = '50000000-0000-0000-0000-0000000000a1';
select is((select pasta_id from ferramentas where id = '60000000-0000-0000-0000-000000000001'), null, 'Apagar a pasta não apaga a análise');
select throws_ok($$ insert into ia_usos (empresa_id, funcao) values ('10000000-0000-0000-0000-00000000000a', 'x') $$, '42501', null, 'Uso de IA só pelo servidor');

select * from finish();
rollback;
