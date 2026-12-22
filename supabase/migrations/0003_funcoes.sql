-- =====================================================================
-- Gestor — 0003: funções de negócio, limites dos planos e gatilhos
-- =====================================================================

-- ---------- Categorias financeiras padrão (criadas para cada novo usuário) ----------
create or replace function criar_categorias_padrao(p_usuario uuid) returns void
language sql security definer set search_path = public as $$
  insert into fin_categorias (usuario_id, nome, tipo, cor, icone) values
    (p_usuario, 'Salário',     'receita', '#12B886', 'wallet'),
    (p_usuario, 'Extra',       'receita', '#3B5BDB', 'sparkles'),
    (p_usuario, 'Moradia',     'despesa', '#7048E8', 'home'),
    (p_usuario, 'Alimentação', 'despesa', '#F59F00', 'utensils'),
    (p_usuario, 'Transporte',  'despesa', '#1C7ED6', 'car'),
    (p_usuario, 'Saúde',       'despesa', '#E03131', 'heart-pulse'),
    (p_usuario, 'Educação',    'despesa', '#0CA678', 'graduation-cap'),
    (p_usuario, 'Lazer',       'despesa', '#E64980', 'party-popper'),
    (p_usuario, 'Contas',      'despesa', '#868E96', 'receipt'),
    (p_usuario, 'Outros',      'despesa', '#ADB5BD', 'circle');
$$;

create or replace function trg_usuario_novo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform criar_categorias_padrao(new.id);
  return new;
end $$;
create trigger usuario_novo after insert on usuarios for each row execute function trg_usuario_novo();

-- ---------- Criar conta da empresa (chamada logo após o signUp) ----------
create or replace function criar_empresa(p_nome_empresa text, p_nome_usuario text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_empresa uuid; v_email text;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro.'; end if;
  if exists (select 1 from usuarios where id = auth.uid()) then
    raise exception 'Este usuário já pertence a uma empresa.';
  end if;
  select email into v_email from auth.users where id = auth.uid();

  insert into empresas (nome) values (p_nome_empresa) returning id into v_empresa;
  insert into usuarios (id, empresa_id, nome, email, perfil)
    values (auth.uid(), v_empresa, p_nome_usuario, v_email, 'admin');
  insert into identidade (empresa_id) values (v_empresa);
  insert into perspectivas (empresa_id, nome, ordem, cor) values
    (v_empresa, 'Financeira', 1, '#3B5BDB'),
    (v_empresa, 'Clientes', 2, '#7048E8'),
    (v_empresa, 'Processos Internos', 3, '#1C7ED6'),
    (v_empresa, 'Aprendizado e Crescimento', 4, '#5F3DC4');
  return v_empresa;
end $$;

-- ---------- Aceitar convite (primeiro acesso do convidado, após definir a senha) ----------
-- O link traz o token em texto; aqui comparamos o hash SHA-256 guardado em convite_tokens.
create or replace function aceitar_convite(p_token text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare c convites; v_email text;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro.' using errcode = '42501'; end if;
  if p_token is null or length(p_token) < 32 then raise exception 'Convite inválido ou expirado.'; end if;

  select cv.* into c from convites cv join convite_tokens t on t.convite_id = cv.id
   where t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and cv.aceito_em is null and cv.expira_em > now()
   for update of cv;
  if not found then raise exception 'Convite inválido ou expirado.'; end if;

  select email into v_email from auth.users where id = auth.uid();
  if lower(v_email) <> lower(c.email) then raise exception 'Convite inválido ou expirado.'; end if;
  if exists (select 1 from usuarios where id = auth.uid()) then
    raise exception 'Este usuário já pertence a uma empresa.';
  end if;

  insert into usuarios (id, empresa_id, nome, email, perfil, setor_id, assistente_concluido)
    values (auth.uid(), c.empresa_id, c.nome, c.email, c.perfil, c.setor_id, true);
  update convites set aceito_em = now() where id = c.id;
  delete from convite_tokens where convite_id = c.id;   -- token de uso único
  return c.empresa_id;
end $$;

-- ---------- Limites do plano Essencial ----------
create or replace function limite_plano(p_recurso text) returns int
language sql immutable as $$
  select case p_recurso
    when 'usuarios'  then 5  when 'setores'  then 3  when 'objetivos' then 12
    when 'kpis'      then 15 when 'planos'   then 20 when 'projetos'  then 10
  end
$$;

create or replace function plano_da_empresa(p_empresa uuid) returns plano_assinatura
language sql stable security definer set search_path = public as $$
  select plano from empresas where id = p_empresa
$$;

-- Iniciativa "ativa": não cancelada e ainda não 100% concluída.
create or replace function iniciativa_ativa(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select status_manual from iniciativas where id = p_id) is distinct from 'cancelado', false)
     and coalesce((select avg(pct_conclusao) from acoes where iniciativa_id = p_id and status <> 'Cancelado'), 0) < 100
$$;

-- Cota dos dados de exemplo (igual ao tamanho da carga em src/seed/exemplo.ts).
create or replace function checar_cota_exemplo(p_tabela text, p_empresa uuid, p_tipo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_total int; v_cota int;
begin
  v_cota := case p_tabela when 'usuarios' then 6 when 'setores' then 6 when 'objetivos' then 8
    when 'kpis' then 5 when 'iniciativas' then (case when p_tipo = 'plano' then 6 else 10 end) end;
  execute format('select count(*) from %I where empresa_id = $1 and exemplo %s', p_tabela,
    case when p_tabela = 'iniciativas' then format('and (tipo = ''plano'') = %L', p_tipo = 'plano') else '' end)
    into v_total using p_empresa;
  if v_total >= v_cota then
    raise exception 'LIMITE_EXEMPLO' using hint = 'Apague os dados de exemplo antes de carregar de novo.';
  end if;
end $$;

create or replace function trg_limite() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_total int; v_recurso text; v_limite int;
begin
  if plano_da_empresa(new.empresa_id) = 'profissional' then return new; end if;
  -- Dados de exemplo não contam no limite do plano, mas têm cota fixa (o tamanho da carga de
  -- exemplo). Sem a cota, marcar exemplo = true seria um jeito de burlar o limite do Essencial.
  if new.exemplo is true then
    perform checar_cota_exemplo(tg_table_name, new.empresa_id, to_jsonb(new)->>'tipo');
    return new;
  end if;

  v_recurso := tg_argv[0];
  if v_recurso = 'usuarios' then
    select count(*) into v_total from usuarios where empresa_id = new.empresa_id and ativo and not exemplo;
  elsif v_recurso = 'setores' then
    select count(*) into v_total from setores where empresa_id = new.empresa_id and not exemplo;
  elsif v_recurso = 'objetivos' then
    select count(*) into v_total from objetivos where empresa_id = new.empresa_id and not exemplo;
  elsif v_recurso = 'kpis' then
    select count(*) into v_total from kpis where empresa_id = new.empresa_id and not exemplo;
  elsif v_recurso = 'iniciativas' then
    if new.tipo = 'plano' then v_recurso := 'planos'; else v_recurso := 'projetos'; end if;
    select count(*) into v_total from iniciativas
      where empresa_id = new.empresa_id and not exemplo
        and (case when new.tipo = 'plano' then tipo = 'plano' else tipo in ('projeto','rotina') end)
        and iniciativa_ativa(id);
  end if;

  v_limite := limite_plano(v_recurso);
  if v_total >= v_limite then
    raise exception 'LIMITE_PLANO:%:%', v_recurso, v_limite
      using hint = 'Disponível no Profissional';
  end if;
  return new;
end $$;

create trigger limite_usuarios    before insert on usuarios    for each row execute function trg_limite('usuarios');
create trigger limite_setores     before insert on setores     for each row execute function trg_limite('setores');
create trigger limite_objetivos   before insert on objetivos   for each row execute function trg_limite('objetivos');
create trigger limite_kpis        before insert on kpis        for each row execute function trg_limite('kpis');
create trigger limite_iniciativas before insert on iniciativas for each row execute function trg_limite('iniciativas');

-- Essencial: 1 KPI por plano.
create or replace function trg_um_kpi_por_plano() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if plano_da_empresa(new.empresa_id) = 'essencial'
     and exists (select 1 from iniciativa_kpis where iniciativa_id = new.iniciativa_id) then
    raise exception 'LIMITE_PLANO:kpis_por_plano:1' using hint = 'Disponível no Profissional';
  end if;
  return new;
end $$;
create trigger um_kpi_por_plano before insert on iniciativa_kpis
  for each row execute function trg_um_kpi_por_plano();

-- Setas de causa e efeito e perspectivas extras: só Profissional.
create or replace function trg_so_profissional() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if plano_da_empresa(new.empresa_id) <> 'profissional' then
    raise exception 'RECURSO_PROFISSIONAL:%', tg_table_name using hint = 'Disponível no Profissional';
  end if;
  return new;
end $$;
create trigger relacoes_profissional before insert on relacoes_objetivos
  for each row execute function trg_so_profissional();

-- ---------- Ações: data de conclusão e "última atualização" da iniciativa ----------
create or replace function trg_acoes_conclusao() returns trigger
language plpgsql as $$
begin
  if new.status = 'Concluído' and (tg_op = 'INSERT' or old.status is distinct from 'Concluído') then
    new.pct_conclusao := 100;
    new.conclusao := coalesce(new.conclusao, current_date);
  elsif new.status <> 'Concluído' and tg_op = 'UPDATE' and old.status = 'Concluído' then
    new.conclusao := null;
  end if;
  return new;
end $$;
create trigger acoes_conclusao before insert or update on acoes
  for each row execute function trg_acoes_conclusao();

create or replace function trg_toca_iniciativa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update iniciativas set atualizado_em = now()
   where id = coalesce(new.iniciativa_id, old.iniciativa_id);
  return null;
end $$;
create trigger acoes_toca_iniciativa after insert or update or delete on acoes
  for each row execute function trg_toca_iniciativa();

-- ---------- Finanças: gerar despesas recorrentes do mês (idempotente) ----------
-- Chamada pelo app ao abrir Finanças; também pode rodar via pg_cron no dia 1.
create or replace function gerar_recorrentes(p_ano int, p_mes int) returns int
language plpgsql security invoker set search_path = public as $$
declare v_inicio date := make_date(p_ano, p_mes, 1); v_qtd int;
begin
  insert into fin_lancamentos (usuario_id, tipo, descricao, valor, data, categoria_id, pago, recorrente_mensal, origem_id)
  select l.usuario_id, l.tipo, l.descricao, l.valor, v_inicio, l.categoria_id, false, false, l.id
    from fin_lancamentos l
   where l.usuario_id = auth.uid()
     and l.recorrente_mensal
     and l.data < v_inicio
     and not exists (
       select 1 from fin_lancamentos g
        where g.origem_id = l.id and date_trunc('month', g.data) = v_inicio);
  get diagnostics v_qtd = row_count;
  return v_qtd;
end $$;

-- ---------- Dados de exemplo ----------
-- Usuários de exemplo precisam existir em auth.users; esta função cria contas sem senha
-- (não conseguem entrar) só para aparecerem como responsáveis. Só o admin chama.
create or replace function criar_usuarios_exemplo(p_usuarios jsonb) returns setof usuarios
language plpgsql security definer set search_path = public, auth as $$
declare u jsonb; v_id uuid;
begin
  if not is_admin() then raise exception 'Somente o Administrador.'; end if;
  for u in select * from jsonb_array_elements(p_usuarios) loop
    v_id := gen_random_uuid();
    insert into auth.users (id, email, aud, role) values (v_id, v_id || '@exemplo.gestor', 'authenticated', 'authenticated');
    return query insert into usuarios (id, empresa_id, nome, email, cargo, perfil, setor_id, exemplo, assistente_concluido)
      values (v_id, current_empresa_id(), u->>'nome', u->>'email', u->>'cargo',
              (u->>'perfil')::perfil_usuario, nullif(u->>'setor_id','')::uuid, true, true)
      returning *;
  end loop;
end $$;

-- Apaga tudo que foi marcado como exemplo (as tabelas filhas caem em cascata).
create or replace function apagar_dados_exemplo() returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_emp uuid := current_empresa_id();
begin
  if not is_admin() then raise exception 'Somente o Administrador.'; end if;
  delete from iniciativas where empresa_id = v_emp and exemplo;
  delete from kpis        where empresa_id = v_emp and exemplo;
  delete from objetivos   where empresa_id = v_emp and exemplo;
  -- Defesa em profundidade: só apaga contas criadas por criar_usuarios_exemplo (e-mail técnico),
  -- nunca a conta de uma pessoa real, mesmo que alguém consiga marcá-la como exemplo.
  delete from auth.users where email like '%@exemplo.gestor'
     and id in (select id from usuarios where empresa_id = v_emp and exemplo);
  delete from setores     where empresa_id = v_emp and exemplo;
end $$;

-- Perfis Gestor e Leitor: só no Profissional (dados de exemplo ficam de fora).
create or replace function trg_perfil_do_plano() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.perfil in ('gestor', 'leitor') and plano_da_empresa(new.empresa_id) = 'essencial'
     and not coalesce((to_jsonb(new)->>'exemplo')::boolean, false) then
    raise exception 'RECURSO_PROFISSIONAL:perfis' using hint = 'Disponível no Profissional';
  end if;
  return new;
end $$;
create trigger usuarios_perfil_plano before insert or update of perfil on usuarios
  for each row execute function trg_perfil_do_plano();
create trigger convites_perfil_plano before insert or update of perfil on convites
  for each row execute function trg_perfil_do_plano();
