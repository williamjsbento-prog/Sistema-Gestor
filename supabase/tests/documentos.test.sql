-- Testes de 0008 (setores em árvore e Gestão de Documentos). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(26);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@a.com'), ('00000000-0000-0000-0000-0000000000a2', 'gestor@a.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'membro@a.com'), ('00000000-0000-0000-0000-0000000000a4', 'leitor@a.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'admin@b.com');
insert into empresas (id, nome, plano) values
  ('10000000-0000-0000-0000-00000000000a', 'Empresa A', 'profissional'), ('10000000-0000-0000-0000-00000000000b', 'Empresa B', 'essencial');
insert into setores (id, empresa_id, nome) values
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Operações'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Setor B');
insert into usuarios (id, empresa_id, nome, email, perfil, setor_id) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Admin A', 'admin@a.com', 'admin', null),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Gestor A', 'gestor@a.com', 'gestor', '20000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'Membro A', 'membro@a.com', 'membro', null),
  ('00000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', 'Leitor A', 'leitor@a.com', 'leitor', null),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Admin B', 'admin@b.com', 'admin', null);
insert into documentos (id, empresa_id, codigo, titulo, tipo) values
  ('30000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'POP-001', 'Doc da B', 'procedimento');

create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;

-- ---------- Setores ----------
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$ insert into setores (id, nome, pai_id) values
  ('20000000-0000-0000-0000-0000000000a2', 'Logística', '20000000-0000-0000-0000-0000000000a1'),
  ('20000000-0000-0000-0000-0000000000a3', 'Expedição', '20000000-0000-0000-0000-0000000000a2') $$, 'Admin cria subclassificações');
select throws_ok($$ update setores set pai_id = '20000000-0000-0000-0000-0000000000a3' where id = '20000000-0000-0000-0000-0000000000a1' $$,
  '23514', null, 'Não cria ciclo');
select throws_ok($$ insert into setores (nome, pai_id) values ('X', '20000000-0000-0000-0000-0000000000b1') $$,
  '42501', null, 'Não pendura setor em setor de outra empresa');
select pg_temp.logar('00000000-0000-0000-0000-0000000000b1');
select lives_ok($$ insert into setores (nome, pai_id) values ('Sub 1', '20000000-0000-0000-0000-0000000000b1'), ('Sub 2', '20000000-0000-0000-0000-0000000000b1');
                  insert into setores (nome) values ('Comercial'), ('Financeiro') $$, 'Subclassificações não contam no limite do Essencial (3)');
select throws_ok($$ insert into setores (nome) values ('Quarto') $$, 'P0001', null, 'Quarto setor principal bate no limite');
select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
select ok(pode_editar_setor('20000000-0000-0000-0000-0000000000a3'), 'Gestor do setor pai edita a subclassificação');

-- ---------- Documentos ----------
select pg_temp.logar('00000000-0000-0000-0000-0000000000a3');
select lives_ok($$ insert into documentos (id, codigo, titulo, tipo) values
  ('30000000-0000-0000-0000-00000000000a', 'pop-001', 'Recebimento de mercadorias', 'procedimento') $$, 'Membro cria documento');
select is((select codigo || ':' || status from documentos where id = '30000000-0000-0000-0000-00000000000a'), 'POP-001:rascunho', 'Código em maiúsculas, nasce em rascunho');
select is((select count(*)::int from documento_versoes where documento_id = '30000000-0000-0000-0000-00000000000a' and numero = 0), 1, 'Nasce com a Rev. 00');
select is((select count(*)::int from documentos), 1, 'Não vê documentos de outra empresa');
select throws_ok($$ update documentos set status = 'vigente' $$, '42501', null, 'Status não se muda direto');
update documento_versoes set conteudo = '# Objetivo' where documento_id = '30000000-0000-0000-0000-00000000000a';
select throws_ok($$ select doc_enviar_aprovacao((select id from documento_versoes where numero = 0),
  null, array['00000000-0000-0000-0000-0000000000a3']::uuid[]) $$, 'P0001', null, 'Não aprova a própria versão');
select throws_ok($$ select doc_enviar_aprovacao((select id from documento_versoes where numero = 0),
  null, array['00000000-0000-0000-0000-0000000000b1']::uuid[]) $$, '42501', null, 'Aprovador de outra empresa é recusado');
select lives_ok($$ select doc_enviar_aprovacao((select id from documento_versoes where numero = 0),
  array['00000000-0000-0000-0000-0000000000a2']::uuid[], array['00000000-0000-0000-0000-0000000000a1']::uuid[]) $$, 'Envia para revisão e aprovação');
update documento_versoes set conteudo = 'mudei depois de enviar' where numero = 0;
select is((select conteudo from documento_versoes where numero = 0), '# Objetivo', 'Versão em aprovação não se edita');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a4');
select is((select count(*)::int from documento_versoes), 0, 'Leitor não vê rascunhos');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select doc_decidir((select id from documento_aprovacoes where etapa = 'aprovacao'), true) $$, 'P0001', null,
  'Aprovador espera a revisão');
select pg_temp.logar('00000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select doc_decidir((select id from documento_aprovacoes where etapa = 'revisao'), true) $$, '42501', null,
  'Só o próprio revisor decide');
select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select doc_decidir((select id from documento_aprovacoes where etapa = 'revisao'), false, '') $$, 'P0001', null,
  'Reprovar exige comentário');
select is(doc_decidir((select id from documento_aprovacoes where etapa = 'revisao'), true, 'ok'), 'em_aprovacao', 'Revisão concluída');
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select is(doc_decidir((select id from documento_aprovacoes where etapa = 'aprovacao'), true), 'aprovada', 'Aprovação publica a versão');
select is((select status || ':' || (proxima_revisao is not null)::text from documentos where id = '30000000-0000-0000-0000-00000000000a'),
  'vigente:true', 'Documento vigente com próxima revisão');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a4');
select lives_ok($$ insert into documento_leituras (versao_id) select id from documento_versoes where status = 'aprovada' $$, 'Leitor confirma leitura da vigente');
select pg_temp.logar('00000000-0000-0000-0000-0000000000a3');
select ok(doc_nova_revisao('30000000-0000-0000-0000-00000000000a') is not null, 'Membro autor abre nova revisão');
select is((select max(numero) from documento_versoes where status = 'rascunho'), 1, 'Nova revisão é a Rev. 01');
select throws_ok($$ select doc_nova_revisao('30000000-0000-0000-0000-00000000000a') $$, 'P0001', null, 'Só uma revisão em andamento');

select * from finish();
rollback;
