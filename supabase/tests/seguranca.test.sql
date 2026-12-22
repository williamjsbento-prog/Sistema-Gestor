-- Testes dos controles de segurança de 0004 (pgTAP). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(21);

-- ---------- Cenário (como superusuário) ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@a.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'membro@a.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'admin@b.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'novo@a.com');
insert into empresas (id, nome) values
  ('10000000-0000-0000-0000-00000000000a', 'Empresa A'), ('10000000-0000-0000-0000-00000000000b', 'Empresa B');
insert into usuarios (id, empresa_id, nome, email, perfil) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Admin A', 'admin@a.com', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Membro A', 'membro@a.com', 'membro'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Admin B', 'admin@b.com', 'admin');
insert into iniciativas (id, empresa_id, tipo, codigo, nome) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'plano', '1', 'Plano A');
-- Convite com token "t" x 40, guardado só como hash
insert into convites (id, empresa_id, email, nome) values
  ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'novo@a.com', 'Novo');
insert into convite_tokens (convite_id, token_hash) values
  ('60000000-0000-0000-0000-000000000001', encode(extensions.digest(repeat('t', 40), 'sha256'), 'hex'));

create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;

-- ---------- Menor privilégio ----------
set local role anon;
select throws_ok($$ select * from empresas $$, '42501', null, 'anon não lê nenhuma tabela');
select throws_ok($$ select criar_empresa('X', 'Y') $$, '42501', null, 'anon não executa RPC');

set local role authenticated;
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select criar_categorias_padrao('00000000-0000-0000-0000-0000000000b1') $$, '42501', null,
  'Função interna (criar categorias para outro usuário) não é exposta');
select throws_ok($$ select plano_da_empresa('10000000-0000-0000-0000-00000000000b') $$, '42501', null,
  'Função que revelaria o plano de outra empresa não é exposta');
select throws_ok($$ truncate acoes $$, '42501', null, 'TRUNCATE (que ignora RLS) é negado');

-- ---------- CRUD / FLS ----------
select throws_ok($$ update empresas set plano = 'profissional' $$, '42501', null, 'Admin não muda o plano direto na coluna');
select lives_ok($$ select trocar_plano('profissional') $$, 'Plano muda só pela função trocar_plano');
select trocar_plano('essencial');
select throws_ok($$ update usuarios set email = 'x@y.com' where id = '00000000-0000-0000-0000-0000000000a2' $$, '42501', null,
  'E-mail do usuário não é editável pela API');
select throws_ok($$ update iniciativas set exemplo = true $$, '42501', null, 'Selo de exemplo é imutável');
select throws_ok($$ select * from convite_tokens $$, '42501', null, 'Ninguém lê tokens de convite, nem o admin');
select throws_ok($$ insert into convites (email, nome) values ('a@b.com', 'A') $$, '42501', null,
  'Convite só nasce pela função criar_convite');
select lives_ok($$ select criar_convite('Outra@A.com', 'Outra', 'membro', null) $$, 'Admin cria convite pela função');

-- ---------- Referências entre empresas (IDOR) ----------
select throws_ok($$ insert into acoes (iniciativa_id, o_que, responsavel_id)
  values ('20000000-0000-0000-0000-00000000000a', 'X', '00000000-0000-0000-0000-0000000000b1') $$, '42501', null,
  'Ação não aceita responsável de outra empresa');

-- ---------- Validação ----------
select throws_ok($$ insert into setores (nome, cor) values ('S', 'red; background:url(https://x)') $$, '23514', null,
  'Cor só aceita hexadecimal');

-- ---------- Cota dos dados de exemplo ----------
insert into setores (nome, exemplo) select 'Ex ' || g, true from generate_series(1, 6) g;
select throws_ok($$ insert into setores (nome, exemplo) values ('Ex 7', true) $$, 'P0001', null,
  'Marcar como exemplo não burla o limite do plano');

-- ---------- Auditoria ----------
update usuarios set cargo = 'Analista' where id = '00000000-0000-0000-0000-0000000000a2';
select ok((select count(*) from auditoria where tabela = 'usuarios' and depois->>'cargo' = 'Analista') = 1,
  'Mudança em usuário fica na auditoria (só o campo alterado)');

select set_config('teste.categoria_do_admin', (select id::text from fin_categorias limit 1), true);

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from auditoria), 0, 'Membro não lê a auditoria');
select throws_ok($$ insert into fin_lancamentos (tipo, descricao, valor, categoria_id)
  values ('despesa', 'X', 1, current_setting('teste.categoria_do_admin')::uuid) $$, '42501', null,
  'Membro não usa categoria financeira de outra pessoa (só vê as próprias)');
select throws_ok($$ insert into carreira_metas (titulo, link) values ('Curso', 'javascript:alert(1)') $$, '23514', null,
  'Link só aceita http(s)');

-- ---------- Convite com token de uso único ----------
select pg_temp.logar('00000000-0000-0000-0000-0000000000a3');
select is(aceitar_convite(repeat('t', 40)), '10000000-0000-0000-0000-00000000000a'::uuid, 'Convite aceito pelo hash do token');
select throws_ok($$ select aceitar_convite(repeat('t', 40)) $$, 'P0001', null, 'Token não pode ser usado de novo');

select * from finish();
rollback;
