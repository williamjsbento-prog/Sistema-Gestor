-- Testes das funções de negócio (pgTAP). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'dono@x.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'gestor@x.com');
create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;

-- criar_empresa: cria empresa, admin, 4 perspectivas e 10 categorias financeiras
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select criar_empresa('Empresa X', 'Dona');
select is(current_perfil()::text, 'admin', 'Quem cria a conta vira Administrador');
select is((select count(*)::int from perspectivas), 4, '4 perspectivas padrão');
select is((select count(*)::int from fin_categorias), 10, '10 categorias financeiras padrão');

-- Limite do Essencial: 3 setores
insert into setores (nome) values ('S1'), ('S2'), ('S3');
select throws_ok($$ insert into setores (nome) values ('S4') $$, 'P0001', null, 'Essencial: no máximo 3 setores');

-- Essencial: 1 KPI por plano
insert into kpis (id, nome) values ('40000000-0000-0000-0000-000000000001', 'K1'), ('40000000-0000-0000-0000-000000000002', 'K2');
insert into iniciativas (id, tipo, codigo, nome) values ('50000000-0000-0000-0000-000000000001', 'plano', '1', 'P');
insert into iniciativa_kpis (iniciativa_id, kpi_id) values ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001');
select throws_ok($$ insert into iniciativa_kpis (iniciativa_id, kpi_id) values ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002') $$,
  'P0001', null, 'Essencial: 1 KPI por plano');

-- Gestor edita só o próprio setor (perfil Gestor exige Profissional)
select trocar_plano('profissional');
reset role;
insert into usuarios (id, empresa_id, nome, email, perfil, setor_id)
  select '00000000-0000-0000-0000-0000000000a2', empresa_id, 'Gestor', 'gestor@x.com', 'gestor', (select id from setores where nome = 'S1')
  from usuarios where id = '00000000-0000-0000-0000-0000000000a1';
set local role authenticated;
select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
insert into kpis (nome, setor_id) select 'KPI do S1', id from setores where nome = 'S1';
select is((select count(*)::int from kpis where nome = 'KPI do S1'), 1, 'Gestor cria KPI no próprio setor');
select throws_ok($$ insert into kpis (nome, setor_id) select 'KPI do S2', id from setores where nome = 'S2' $$,
  '42501', null, 'Gestor não cria KPI em outro setor');

-- Despesa recorrente gerada uma única vez no mês
insert into fin_lancamentos (tipo, descricao, valor, data, recorrente_mensal) values ('despesa', 'Aluguel', 1500, '2026-01-05', true);
select gerar_recorrentes(2026, 2); select gerar_recorrentes(2026, 2);
select is((select count(*)::int from fin_lancamentos where data = '2026-02-01' and not pago), 1, 'Recorrente gerada 1x como pendente');

select * from finish();
rollback;
