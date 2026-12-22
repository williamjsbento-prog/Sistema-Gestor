-- =====================================================================
-- Gestor — 0004: endurecimento de segurança
-- Práticas do Secure Coding Guide / Security Review do Salesforce, traduzidas para Postgres:
--   Sharing ("with sharing")        → RLS (0002) + funções SECURITY DEFINER revisadas
--   CRUD/FLS                        → privilégios por tabela e POR COLUNA (seção 2)
--   IDOR / referências entre orgs   → gatilho "mesma empresa" (seção 3)
--   Validação de entrada            → CHECK constraints (seção 4)
--   Setup Audit Trail / History     → tabela auditoria (seção 5)
--   Menor privilégio                → nada para anon; EXECUTE só no que a API usa (seção 7)
-- Esta seção 7 fica no FIM de propósito: as funções criadas aqui herdariam EXECUTE público.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Funções de negócio que antes eram escrita direta na tabela
-- ---------------------------------------------------------------------
alter table convites add column if not exists criado_em timestamptz not null default now();

-- Troca de plano: o admin NÃO tem UPDATE na coluna empresas.plano (seção 2).
-- TODO cobrança: quando o gateway (Asaas/Stripe/Mercado Pago) entrar, revogue o EXECUTE
-- desta função de authenticated e deixe só o webhook (service role) mudar o plano.
create or replace function trocar_plano(p_plano plano_assinatura) returns void
language plpgsql security definer set search_path = public as $$
declare v_emp uuid := current_empresa_id();
begin
  if not is_admin() then raise exception 'Somente o Administrador.' using errcode = '42501'; end if;
  if p_plano = 'essencial' then
    if (select count(*) from usuarios where empresa_id = v_emp and ativo and not exemplo) > limite_plano('usuarios') then
      raise exception 'Desative usuários até ficar com %, o limite do Essencial.', limite_plano('usuarios');
    end if;
    if exists (select 1 from usuarios where empresa_id = v_emp and ativo and not exemplo and perfil in ('gestor', 'leitor')) then
      raise exception 'Mude os perfis Gestor e Leitor para Membro antes de voltar ao Essencial.';
    end if;
  end if;
  update empresas set plano = p_plano where id = v_emp;
end $$;

-- Criar convite: valida, aplica o limite do plano (contando convites pendentes) e limita a
-- quantidade por dia, para que uma conta comprometida não vire disparador de e-mails.
create or replace function criar_convite(p_email text, p_nome text, p_perfil perfil_usuario, p_setor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_emp uuid := current_empresa_id(); v_id uuid; v_ocupados int;
begin
  if not is_admin() then raise exception 'Somente o Administrador.' using errcode = '42501'; end if;
  p_email := lower(trim(p_email));
  if exists (select 1 from usuarios where empresa_id = v_emp and lower(email) = p_email) then
    raise exception 'Esta pessoa já está na empresa.';
  end if;
  if exists (select 1 from convites where empresa_id = v_emp and lower(email) = p_email
               and aceito_em is null and expira_em > now()) then
    raise exception 'Já existe um convite pendente para este e-mail.';
  end if;
  if (select count(*) from convites where empresa_id = v_emp and criado_em > now() - interval '1 day') >= 30 then
    raise exception 'Limite de 30 convites por dia atingido. Tente amanhã.';
  end if;
  if plano_da_empresa(v_emp) = 'essencial' then
    select (select count(*) from usuarios where empresa_id = v_emp and ativo and not exemplo)
         + (select count(*) from convites where empresa_id = v_emp and aceito_em is null and expira_em > now())
      into v_ocupados;
    if v_ocupados >= limite_plano('usuarios') then
      raise exception 'LIMITE_PLANO:usuarios:%', limite_plano('usuarios') using hint = 'Disponível no Profissional';
    end if;
  end if;
  insert into convites (empresa_id, email, nome, perfil, setor_id)
    values (v_emp, p_email, trim(p_nome), p_perfil, p_setor) returning id into v_id;
  return v_id;
end $$;

-- notas.atualizado_em é do servidor, não do cliente.
create or replace function trg_nota_atualizada() returns trigger language plpgsql as $$
begin new.atualizado_em := now(); return new; end $$;
create trigger nota_atualizada before update on notas for each row execute function trg_nota_atualizada();

-- ---------------------------------------------------------------------
-- 2. CRUD e FLS: o que cada coluna aceita pela API
-- ---------------------------------------------------------------------
-- O Supabase concede ALL (inclusive TRUNCATE, que ignora RLS) a anon e authenticated.
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Regra geral: authenticated atualiza qualquer coluna, MENOS chaves de dono e o selo de exemplo.
do $$
declare t text; cols text;
begin
  for t in select table_name from information_schema.tables
            where table_schema = 'public' and table_type = 'BASE TABLE'
              and table_name not in ('empresas', 'usuarios', 'convites', 'convite_tokens') loop
    select string_agg(quote_ident(column_name), ', ') into cols
      from information_schema.columns
     where table_schema = 'public' and table_name = t
       and column_name not in ('id', 'empresa_id', 'usuario_id', 'exemplo', 'criado_em', 'atualizado_em');
    execute format('revoke update on %I from authenticated', t);
    if cols is not null then execute format('grant update (%s) on %I to authenticated', cols, t); end if;
  end loop;
end $$;

-- empresas: nada de INSERT/DELETE; plano só por trocar_plano().
revoke insert, update, delete on empresas from authenticated;
grant update (nome, logo_url, pesos_matriz) on empresas to authenticated;

-- usuarios: entram só por criar_empresa/aceitar_convite; e-mail vem do Auth; exemplo é imutável.
-- (perfil, setor e ativo ainda passam pelo gatilho usuarios_protege: só o admin muda.)
revoke insert, update, delete on usuarios from authenticated;
grant update (nome, cargo, foto_url, perfil, setor_id, ativo, assistente_concluido) on usuarios to authenticated;

-- convites: criados só por criar_convite(); o admin pode listar e cancelar (DELETE).
revoke insert, update on convites from authenticated;

-- convite_tokens: nenhum acesso pela API (RLS sem política + sem privilégio).
revoke all on convite_tokens from authenticated, anon;

-- ---------------------------------------------------------------------
-- 3. Referências sempre dentro da mesma empresa (ou do mesmo dono, no Meu espaço)
-- Chave estrangeira só garante que o ID existe; sem isto, alguém poderia ligar uma ação a um
-- responsável de OUTRA empresa ou um lançamento à categoria de outra pessoa (IDOR).
-- Argumentos: 'coluna:tabela_alvo[:usuario]'.
-- ---------------------------------------------------------------------
create or replace function trg_referencias_mesmo_dono() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  arg text; col text; alvo text; modo text;
  j jsonb := to_jsonb(new); v_id uuid; v_dono uuid; v_base uuid;
begin
  foreach arg in array tg_argv loop
    col  := split_part(arg, ':', 1);
    alvo := split_part(arg, ':', 2);
    modo := coalesce(nullif(split_part(arg, ':', 3), ''), 'empresa');
    v_id := (j->>col)::uuid;
    continue when v_id is null;
    continue when tg_op = 'UPDATE' and (to_jsonb(old)->>col) is not distinct from (j->>col);

    if modo = 'usuario' then
      execute format('select usuario_id from %I where id = $1', alvo) into v_dono using v_id;
      v_base := (j->>'usuario_id')::uuid;
    else
      execute format('select empresa_id from %I where id = $1', alvo) into v_dono using v_id;
      v_base := coalesce((j->>'empresa_id')::uuid,
                         (select empresa_id from usuarios where id = (j->>'usuario_id')::uuid));
    end if;
    if v_dono is null or v_dono is distinct from v_base then
      raise exception 'REFERENCIA_INVALIDA:%', col using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;

create trigger ref_usuarios before insert or update on usuarios for each row
  execute function trg_referencias_mesmo_dono('setor_id:setores');
create trigger ref_convites before insert or update on convites for each row
  execute function trg_referencias_mesmo_dono('setor_id:setores');
create trigger ref_objetivos before insert or update on objetivos for each row
  execute function trg_referencias_mesmo_dono('perspectiva_id:perspectivas', 'responsavel_id:usuarios');
create trigger ref_relacoes before insert or update on relacoes_objetivos for each row
  execute function trg_referencias_mesmo_dono('origem_id:objetivos', 'destino_id:objetivos');
create trigger ref_kpis before insert or update on kpis for each row
  execute function trg_referencias_mesmo_dono('setor_id:setores', 'responsavel_id:usuarios', 'objetivo_id:objetivos');
create trigger ref_kpi_lancamentos before insert or update on kpi_lancamentos for each row
  execute function trg_referencias_mesmo_dono('kpi_id:kpis');
create trigger ref_kpi_analises before insert or update on kpi_analises for each row
  execute function trg_referencias_mesmo_dono('kpi_id:kpis', 'responsavel_id:usuarios', 'iniciativa_id:iniciativas');
create trigger ref_iniciativas before insert or update on iniciativas for each row
  execute function trg_referencias_mesmo_dono('responsavel_id:usuarios', 'apoio_id:usuarios', 'setor_id:setores', 'objetivo_id:objetivos');
create trigger ref_iniciativa_kpis before insert or update on iniciativa_kpis for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas', 'kpi_id:kpis');
create trigger ref_matriz before insert or update on matriz for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas');
create trigger ref_acoes before insert or update on acoes for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas', 'responsavel_id:usuarios', 'apoio_id:usuarios');
create trigger ref_fin_lancamentos before insert or update on fin_lancamentos for each row
  execute function trg_referencias_mesmo_dono('categoria_id:fin_categorias:usuario', 'origem_id:fin_lancamentos:usuario');
create trigger ref_notas before insert or update on notas for each row
  execute function trg_referencias_mesmo_dono('iniciativa_id:iniciativas');

-- ---------------------------------------------------------------------
-- 4. Validação de entrada no servidor (o cliente valida para ajudar; o banco valida para valer)
-- ---------------------------------------------------------------------
-- Tamanho máximo de todo campo de texto (evita abuso de armazenamento e telas quebradas).
do $$
declare r record; lim int;
begin
  for r in select c.table_name, c.column_name
             from information_schema.columns c
             join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
            where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.data_type = 'text' loop
    lim := case
      when r.column_name in ('nome', 'titulo', 'email', 'codigo', 'cargo', 'etiqueta', 'cargo_atual', 'area_atual',
                             'cargo_desejado', 'periodicidade', 'cor', 'icone', 'token_hash', 'quadrante') then 200
      when r.column_name in ('logo_url', 'foto_url', 'link') then 2000
      else 10000 end;
    execute format('alter table %I add constraint %I check (char_length(%I) <= %s)',
                   r.table_name, left(r.table_name || '_' || r.column_name || '_tamanho', 63), r.column_name, lim);
  end loop;
end $$;

-- Cores entram direto em style=""; só hexadecimal (bloqueia url(...) e outras injeções de CSS).
alter table setores        add constraint setores_cor_hex        check (cor ~ '^#[0-9A-Fa-f]{6}$');
alter table perspectivas   add constraint perspectivas_cor_hex   check (cor ~ '^#[0-9A-Fa-f]{6}$');
alter table fin_categorias add constraint fin_categorias_cor_hex check (cor ~ '^#[0-9A-Fa-f]{6}$');
alter table fin_metas      add constraint fin_metas_cor_hex      check (cor ~ '^#[0-9A-Fa-f]{6}$');
alter table notas          add constraint notas_cor_lista        check (cor in ('amarelo', 'azul', 'roxo', 'verde', 'rosa', 'cinza'));
alter table fin_categorias add constraint fin_categorias_icone   check (icone ~ '^[a-z0-9-]{1,40}$');

-- URLs: só https (nada de javascript:, data: ou http em texto puro).
alter table empresas       add constraint empresas_logo_https  check (logo_url is null or logo_url ~ '^https://[^\s]+$');
alter table usuarios       add constraint usuarios_foto_https  check (foto_url is null or foto_url ~ '^https://[^\s]+$');
alter table carreira_metas add constraint carreira_metas_link  check (link is null or link ~* '^https?://[^\s]+$');

alter table usuarios add constraint usuarios_email_formato check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
alter table convites add constraint convites_email_formato check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

alter table kpis   add constraint kpis_tolerancia_max check (tolerancia_amarelo <= 100);
alter table acoes  add constraint acoes_datas         check (fim is null or inicio is null or fim >= inicio);
alter table acoes  add constraint acoes_quanto        check (quanto is null or quanto >= 0);
alter table fin_metas add constraint fin_metas_guardado check (valor_guardado >= 0);
alter table notas  add constraint notas_checklist     check (jsonb_typeof(checklist) = 'array' and jsonb_array_length(checklist) <= 200);
alter table kpi_lancamentos add constraint kpi_lancamentos_ano check (ano between 2000 and 2100);
alter table kpi_analises    add constraint kpi_analises_ano    check (ano between 2000 and 2100);

-- Pesos (0–10) e notas (1–5) da matriz: exatamente os 8 critérios, todos numéricos.
create or replace function criterios_validos(p jsonb, p_min numeric, p_max numeric) returns boolean
language sql immutable as $$
  select jsonb_typeof(p) = 'object'
     and (select count(*) from jsonb_object_keys(p)) = 8
     and not exists (
       select 1 from jsonb_each(p) e
        where e.key not in ('estrategia', 'cliente', 'financeiro', 'risco', 'custo', 'prazo', 'pessoas', 'complexidade')
           or jsonb_typeof(e.value) <> 'number'
           or (e.value)::numeric not between p_min and p_max)
$$;
alter table empresas add constraint empresas_pesos_validos check (criterios_validos(pesos_matriz, 0, 10));
alter table matriz   add constraint matriz_notas_validas  check (notas is null or criterios_validos(notas, 1, 5));
alter table matriz   add constraint matriz_pesos_validos  check (pesos is null or criterios_validos(pesos, 0, 10));

-- ---------------------------------------------------------------------
-- 5. Trilha de auditoria (equivalente ao Setup Audit Trail + Field History)
-- Registra quem mudou o quê nas tabelas de negócio. O "Meu espaço" NÃO é auditado: é privado.
-- Só leitura, só para o Administrador da própria empresa; ninguém edita nem apaga pela API.
-- ---------------------------------------------------------------------
create table auditoria (
  id          bigint generated always as identity primary key,
  empresa_id  uuid not null,        -- sem FK de propósito: o histórico sobrevive a exclusões
  usuario_id  uuid,                 -- auth.uid() de quem fez; nulo = sistema
  tabela      text not null,
  operacao    text not null check (operacao in ('INSERT', 'UPDATE', 'DELETE')),
  registro_id text,
  antes       jsonb,
  depois      jsonb,
  em          timestamptz not null default now()
);
create index on auditoria (empresa_id, em desc);
alter table auditoria enable row level security;
alter table auditoria force row level security;
create policy auditoria_admin on auditoria for select using (empresa_id = current_empresa_id() and is_admin());

create or replace function trg_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  j_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  j_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  j     jsonb;
  v_emp uuid;
begin
  if tg_op = 'UPDATE' then
    -- Guarda só os campos que mudaram (ignorando carimbos automáticos).
    select jsonb_object_agg(key, value) into j_new
      from jsonb_each(to_jsonb(new)) where key <> 'atualizado_em' and j_old->key is distinct from value;
    if j_new is null then return null; end if;
    select jsonb_object_agg(key, j_old->key) into j_old from jsonb_object_keys(j_new) key;
  end if;
  j := coalesce(to_jsonb(new), to_jsonb(old));
  v_emp := coalesce((j->>'empresa_id')::uuid, case when tg_table_name = 'empresas' then (j->>'id')::uuid end);
  if v_emp is null then return null; end if;

  insert into auditoria (empresa_id, usuario_id, tabela, operacao, registro_id, antes, depois)
  values (v_emp, auth.uid(), tg_table_name, tg_op,
          coalesce(j->>'id', j->>'iniciativa_id', j->>'empresa_id'), j_old, j_new);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['empresas', 'usuarios', 'convites', 'setores', 'identidade', 'valores', 'perspectivas',
                           'objetivos', 'relacoes_objetivos', 'kpis', 'kpi_lancamentos', 'kpi_analises',
                           'iniciativas', 'iniciativa_kpis', 'matriz', 'acoes'] loop
    execute format('create trigger auditoria after insert or update or delete on %I
                    for each row execute function trg_auditoria()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 6. Storage: o bucket já é criado com limites em 0002; aqui nada muda.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 7. Menor privilégio (por último, para cobrir tudo o que foi criado acima)
-- ---------------------------------------------------------------------
-- anon (sem login) não lê nem grava nada: login é obrigatório em todo o produto.
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- Auditoria: só leitura.
revoke all on auditoria from authenticated;
grant select on auditoria to authenticated;

-- Funções: por padrão o Postgres dá EXECUTE a PUBLIC. Tiramos de todos e devolvemos só o necessário.
-- (Gatilhos disparam sem precisar de EXECUTE; funções internas rodam como dono.)
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant execute on function
  -- usadas pelas políticas RLS, pelos DEFAULTs e pelas CHECKs (executam como o usuário)
  current_empresa_id(), current_perfil(), current_setor_id(), current_plano(), is_admin(),
  pode_editar_setor(uuid), pode_editar_iniciativa(uuid), pode_editar_kpi(uuid), pode_lancar_kpi(uuid),
  pode_editar_acao(uuid, uuid, uuid), criterios_validos(jsonb, numeric, numeric),
  -- RPCs chamadas pelo app
  criar_empresa(text, text), aceitar_convite(text), criar_convite(text, text, perfil_usuario, uuid),
  trocar_plano(plano_assinatura), gerar_recorrentes(int, int),
  criar_usuarios_exemplo(jsonb), apagar_dados_exemplo()
to authenticated;
-- Ficam SEM acesso pela API: criar_categorias_padrao (criaria categorias para qualquer usuário),
-- plano_da_empresa e iniciativa_ativa (revelariam dados de outra empresa pelo ID),
-- limite_plano, checar_cota_exemplo e todas as funções de gatilho.
