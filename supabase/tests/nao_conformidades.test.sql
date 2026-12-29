-- Testes de 0012 (Não Conformidades). Rode com: supabase test db
begin;
create extension if not exists pgtap;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@a.com'), ('00000000-0000-0000-0000-0000000000a2', 'membro@a.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'leitor@a.com'), ('00000000-0000-0000-0000-0000000000a4', 'outro@a.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'admin@b.com');
insert into empresas (id, nome, plano) values
  ('10000000-0000-0000-0000-00000000000a', 'Empresa A', 'profissional'), ('10000000-0000-0000-0000-00000000000b', 'Empresa B', 'essencial');
insert into usuarios (id, empresa_id, nome, email, perfil) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Admin A', 'admin@a.com', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Membro A', 'membro@a.com', 'membro'),
  ('00000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'Leitor A', 'leitor@a.com', 'leitor'),
  ('00000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', 'Outro A', 'outro@a.com', 'membro'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Admin B', 'admin@b.com', 'admin');
insert into setores (id, empresa_id, nome) values ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'Setor B');
insert into nao_conformidades (id, empresa_id, descricao) values
  ('90000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'NC da empresa B');

create or replace function pg_temp.logar(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
select lives_ok($$ insert into nao_conformidades (id, descricao, gravidade, acao_imediata, data_ocorrencia) values
  ('90000000-0000-0000-0000-0000000000a1', 'Produto embalado com rótulo errado', 'alta', 'Lote segregado', '2027-03-10') $$, 'Membro registra NC');
select lives_ok($$ insert into nao_conformidades (id, descricao, data_ocorrencia) values
  ('90000000-0000-0000-0000-0000000000a2', 'Segunda NC', '2027-04-01') $$, 'Membro registra outra');
select is((select numero from nao_conformidades where id = '90000000-0000-0000-0000-0000000000a2'), 2, 'Número sequencial por empresa e ano');
select is((select registrado_por from nao_conformidades where id = '90000000-0000-0000-0000-0000000000a1'),
  '00000000-0000-0000-0000-0000000000a2'::uuid, 'Quem registrou é quem está logado');
select is((select count(*)::int from nao_conformidades), 2, 'Não vê NC de outra empresa');
select throws_ok($$ insert into nao_conformidades (descricao, setor_id) values ('X', '20000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'Não liga a setor de outra empresa (IDOR)');
select throws_ok($$ update nao_conformidades set numero = 99 $$, '42501', null, 'Número não é editável');
select throws_ok($$ update nao_conformidades set status = 'encerrada', eficaz = true where id = '90000000-0000-0000-0000-0000000000a1' $$,
  '42501', null, 'Quem só registrou não encerra');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a3');
select throws_ok($$ insert into nao_conformidades (descricao) values ('Leitor tentando') $$, '42501', null, 'Leitor não registra');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
update nao_conformidades set responsavel_id = '00000000-0000-0000-0000-0000000000a4', status = 'em_tratamento'
  where id = '90000000-0000-0000-0000-0000000000a1';

select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
update nao_conformidades set descricao = 'alterado depois' where id = '90000000-0000-0000-0000-0000000000a1';
select is((select descricao from nao_conformidades where id = '90000000-0000-0000-0000-0000000000a1'),
  'Produto embalado com rótulo errado', 'Quem registrou não altera depois que saiu de "aberta"');

select pg_temp.logar('00000000-0000-0000-0000-0000000000a4');
select throws_ok($$ update nao_conformidades set status = 'encerrada' where id = '90000000-0000-0000-0000-0000000000a1' $$,
  '23514', null, 'Encerrar exige dizer se foi eficaz');
select lives_ok($$ update nao_conformidades set status = 'encerrada', eficaz = true, verificacao = 'Sem reincidência em 30 dias'
  where id = '90000000-0000-0000-0000-0000000000a1' $$, 'Responsável encerra com eficácia');
select ok((select encerrada_em is not null and encerrada_por = '00000000-0000-0000-0000-0000000000a4'
  from nao_conformidades where id = '90000000-0000-0000-0000-0000000000a1'), 'Encerramento carimbado');
select pg_temp.logar('00000000-0000-0000-0000-0000000000a2');
delete from nao_conformidades;
select pg_temp.logar('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from nao_conformidades), 2, 'Só admin exclui NC');

select * from finish();
rollback;
