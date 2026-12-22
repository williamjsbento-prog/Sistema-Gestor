-- =====================================================================
-- Gestor — 0001: esquema de dados
-- Todas as tabelas de negócio têm empresa_id; as do "Meu espaço" têm usuario_id.
-- empresa_id e usuario_id são preenchidos por padrão a partir do usuário logado.
-- =====================================================================

-- No Supabase o pgcrypto fica no schema "extensions"; as funções o chamam qualificado.
create extension if not exists pgcrypto with schema extensions;

-- ---------- Tipos ----------
create type plano_assinatura as enum ('essencial', 'profissional');
create type perfil_usuario   as enum ('admin', 'gestor', 'membro', 'leitor');
create type kpi_referencia   as enum ('Maior Melhor', 'Menor Melhor');
create type kpi_tipo         as enum ('Processo', 'Resultado', 'Estrutura');
create type kpi_unidade      as enum ('%', 'número', 'R$', 'dias');
create type situacao_analise as enum ('Dentro do Esperado', 'Fora do Esperado');
create type iniciativa_tipo  as enum ('plano', 'projeto', 'rotina');
create type prioridade       as enum ('Baixa', 'Média', 'Alta');
create type status_manual    as enum ('rascunho', 'cancelado');
create type nivel_ab         as enum ('Alto', 'Baixo');
create type acao_status      as enum ('Não Iniciado', 'Em Andamento', 'Concluído', 'Cancelado');
create type fin_tipo         as enum ('receita', 'despesa');
create type carreira_meta_tipo   as enum ('curso', 'certificação', 'leitura', 'experiência', 'outro');
create type carreira_meta_status as enum ('A fazer', 'Fazendo', 'Feito');

-- ---------- Empresa e usuários ----------
create table empresas (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  logo_url   text,
  plano      plano_assinatura not null default 'essencial',
  -- pesos da matriz (Profissional), editáveis em Configurações
  pesos_matriz jsonb not null default '{"estrategia":1,"cliente":1,"financeiro":1,"risco":1,"custo":1,"prazo":1,"pessoas":1,"complexidade":1}',
  exemplo    boolean not null default false,
  criado_em  timestamptz not null default now()
);

create table setores (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome       text not null,
  cor        text not null default '#3B5BDB',
  exemplo    boolean not null default false
);

create table usuarios (
  id         uuid primary key references auth.users(id) on delete cascade,
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome       text not null,
  email      text not null,
  cargo      text,
  foto_url   text,
  perfil     perfil_usuario not null default 'membro',
  setor_id   uuid references setores(id) on delete set null,
  ativo      boolean not null default true,
  assistente_concluido boolean not null default false,
  exemplo    boolean not null default false,
  criado_em  timestamptz not null default now()
);

create table convites (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  email      text not null,
  nome       text not null,
  perfil     perfil_usuario not null default 'membro',
  setor_id   uuid references setores(id) on delete set null,
  expira_em  timestamptz not null default now() + interval '7 days',
  aceito_em  timestamptz
);

-- O token do convite fica numa tabela separada, sem nenhum acesso pela API, e só como hash
-- SHA-256: nem o Administrador vê o token, e um vazamento do banco não permite aceitar convites.
-- Quem gera o token e envia o e-mail é a Edge Function "convidar" (service role).
create table convite_tokens (
  convite_id uuid primary key references convites(id) on delete cascade,
  token_hash text not null unique
);

-- ---------- Funções auxiliares (usadas como DEFAULT e nas políticas) ----------
-- SECURITY DEFINER para não cair em recursão de RLS ao consultar usuarios.
create or replace function current_empresa_id() returns uuid
language sql stable security definer set search_path = public as $$
  select empresa_id from usuarios where id = auth.uid() and ativo
$$;

create or replace function current_perfil() returns perfil_usuario
language sql stable security definer set search_path = public as $$
  select perfil from usuarios where id = auth.uid() and ativo
$$;

create or replace function current_setor_id() returns uuid
language sql stable security definer set search_path = public as $$
  select setor_id from usuarios where id = auth.uid() and ativo
$$;

create or replace function current_plano() returns plano_assinatura
language sql stable security definer set search_path = public as $$
  select e.plano from empresas e join usuarios u on u.empresa_id = e.id
  where u.id = auth.uid()
$$;

alter table setores  alter column empresa_id set default current_empresa_id();
alter table convites alter column empresa_id set default current_empresa_id();

-- ---------- Estratégia ----------
create table identidade (
  empresa_id uuid primary key default current_empresa_id() references empresas(id) on delete cascade,
  missao     text,
  visao      text,
  proposito  text
);

create table valores (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  nome       text not null,
  descricao  text,
  ordem      int not null default 0
);

create table perspectivas (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  nome       text not null,
  ordem      int not null default 0,
  cor        text not null default '#3B5BDB'
);

create table objetivos (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  perspectiva_id uuid not null references perspectivas(id) on delete cascade,
  titulo         text not null,
  descricao      text,
  responsavel_id uuid references usuarios(id) on delete set null,
  ordem          int not null default 0,
  exemplo        boolean not null default false
);

create table relacoes_objetivos (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  origem_id  uuid not null references objetivos(id) on delete cascade,
  destino_id uuid not null references objetivos(id) on delete cascade,
  unique (origem_id, destino_id),
  check (origem_id <> destino_id)
);

-- ---------- KPIs ----------
create table kpis (
  id                 uuid primary key default gen_random_uuid(),
  empresa_id         uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  setor_id           uuid references setores(id) on delete set null,
  nome               text not null,
  objetivo           text,
  formula            text,
  referencia         kpi_referencia not null default 'Maior Melhor',
  tipo               kpi_tipo not null default 'Resultado',
  unidade            kpi_unidade not null default '%',
  periodicidade      text not null default 'Mensal',
  definicao_meta     text,
  fonte              text,
  coleta             text,
  observacao         text,
  responsavel_id     uuid references usuarios(id) on delete set null,
  objetivo_id        uuid references objetivos(id) on delete set null,
  tolerancia_amarelo numeric not null default 10 check (tolerancia_amarelo >= 0),
  exemplo            boolean not null default false
);

create table kpi_lancamentos (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  kpi_id           uuid not null references kpis(id) on delete cascade,
  ano              int not null,
  mes              int not null check (mes between 1 and 12),
  numerador        numeric,
  denominador      numeric,
  resultado_direto numeric,
  meta             numeric,
  unique (kpi_id, ano, mes)
);

-- ---------- Iniciativas (planos, projetos, rotinas) ----------
create table iniciativas (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  tipo             iniciativa_tipo not null,
  codigo           text not null,
  nome             text not null,
  objetivo_problema text,
  responsavel_id   uuid references usuarios(id) on delete set null,
  apoio_id         uuid references usuarios(id) on delete set null,
  setor_id         uuid references setores(id) on delete set null,
  prioridade       prioridade not null default 'Média',
  report_gestao    boolean not null default false,
  observacoes      text,
  status_manual    status_manual,
  objetivo_id      uuid references objetivos(id) on delete set null,
  atualizado_em    timestamptz not null default now(),
  exemplo          boolean not null default false,
  unique (empresa_id, codigo)
);

create table iniciativa_kpis (
  empresa_id    uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  iniciativa_id uuid not null references iniciativas(id) on delete cascade,
  kpi_id        uuid not null references kpis(id) on delete cascade,
  primary key (iniciativa_id, kpi_id)
);

create table kpi_analises (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  kpi_id         uuid not null references kpis(id) on delete cascade,
  ano            int not null,
  mes            int not null check (mes between 1 and 12),
  situacao       situacao_analise,
  analise        text,
  acao           text,
  responsavel_id uuid references usuarios(id) on delete set null,
  prazo          date,
  status         acao_status not null default 'Não Iniciado',
  iniciativa_id  uuid references iniciativas(id) on delete set null,
  unique (kpi_id, ano, mes)
);

create table matriz (
  iniciativa_id uuid primary key references iniciativas(id) on delete cascade,
  empresa_id    uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  impacto       nivel_ab,
  esforco       nivel_ab,
  notas         jsonb,   -- {estrategia, cliente, financeiro, risco, custo, prazo, pessoas, complexidade} 1..5
  pesos         jsonb,   -- cópia dos pesos usados no cálculo
  quadrante     text     -- calculado pelo módulo calc; guardado para filtros
);

create table acoes (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null default current_empresa_id() references empresas(id) on delete cascade,
  iniciativa_id  uuid not null references iniciativas(id) on delete cascade,
  o_que          text not null,
  por_que        text,
  onde           text,
  como           text,
  quanto         numeric,
  responsavel_id uuid references usuarios(id) on delete set null,
  apoio_id       uuid references usuarios(id) on delete set null,
  inicio         date,
  fim            date,
  conclusao      date,
  pct_conclusao  int not null default 0 check (pct_conclusao between 0 and 100),
  status         acao_status not null default 'Não Iniciado',
  observacao     text,
  ordem          int not null default 0
);

-- ---------- Meu espaço (privado: usuario_id = auth.uid()) ----------
create table fin_categorias (
  id         uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references usuarios(id) on delete cascade,
  nome       text not null,
  tipo       fin_tipo not null,
  cor        text not null default '#6B7280',
  icone      text not null default 'circle'
);

create table fin_lancamentos (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null default auth.uid() references usuarios(id) on delete cascade,
  tipo              fin_tipo not null,
  descricao         text not null,
  valor             numeric(14,2) not null check (valor >= 0),
  data              date not null default current_date,
  categoria_id      uuid references fin_categorias(id) on delete set null,
  pago              boolean not null default false,
  recorrente_mensal boolean not null default false,
  origem_id         uuid references fin_lancamentos(id) on delete set null -- lançamento recorrente que gerou este
);

create table fin_metas (
  id             uuid primary key default gen_random_uuid(),
  usuario_id     uuid not null default auth.uid() references usuarios(id) on delete cascade,
  nome           text not null,
  valor_alvo     numeric(14,2) not null check (valor_alvo > 0),
  valor_guardado numeric(14,2) not null default 0,
  prazo          date,
  cor            text not null default '#7048E8'
);

create table notas (
  id            uuid primary key default gen_random_uuid(),
  usuario_id    uuid not null default auth.uid() references usuarios(id) on delete cascade,
  titulo        text not null default '',
  texto         text not null default '',
  cor           text not null default 'amarelo',
  fixada        boolean not null default false,
  checklist     jsonb not null default '[]',
  etiqueta      text,
  iniciativa_id uuid references iniciativas(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create table carreira (
  usuario_id      uuid primary key default auth.uid() references usuarios(id) on delete cascade,
  cargo_atual     text,
  area_atual      text,
  cargo_desejado  text,
  prazo_desejado  date,
  motivacao       text
);

create table carreira_marcos (
  id            uuid primary key default gen_random_uuid(),
  usuario_id    uuid not null default auth.uid() references usuarios(id) on delete cascade,
  titulo        text not null,
  data_prevista date,
  concluido     boolean not null default false,
  ordem         int not null default 0
);

create table carreira_competencias (
  id             uuid primary key default gen_random_uuid(),
  usuario_id     uuid not null default auth.uid() references usuarios(id) on delete cascade,
  nome           text not null,
  nivel_atual    int not null default 1 check (nivel_atual between 1 and 5),
  nivel_desejado int not null default 3 check (nivel_desejado between 1 and 5)
);

create table carreira_metas (
  id         uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references usuarios(id) on delete cascade,
  titulo     text not null,
  tipo       carreira_meta_tipo not null default 'curso',
  prazo      date,
  status     carreira_meta_status not null default 'A fazer',
  link       text
);

-- ---------- Índices ----------
create index on usuarios (empresa_id);
create index on setores (empresa_id);
create index on objetivos (empresa_id, perspectiva_id);
create index on kpis (empresa_id, setor_id);
create index on kpi_lancamentos (kpi_id, ano);
create index on iniciativas (empresa_id, tipo, setor_id);
create index on acoes (iniciativa_id);
create index on acoes (empresa_id, responsavel_id);
create index on fin_lancamentos (usuario_id, data);
create index on notas (usuario_id);
