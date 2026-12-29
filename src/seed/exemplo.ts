/**
 * "Carregar dados de exemplo" — Empresa Exemplo Ltda.
 * Tudo é marcado com exemplo = true para "Apagar dados de exemplo" remover sem tocar nos dados reais.
 * Usa só a camada `store`, então funciona no Supabase (como Administrador) e no modo demonstração.
 */
import { fimPorDuracao, montarArvore, proximoUtil, reprogramar, resumoMae, type Dep } from '@/domain/cronograma';
import { store } from '@/store';
import { hojeISO, quadrante } from '@/domain/calc';
import type { AcaoStatus, NivelAB, Usuario } from '@/types/db';

const SETORES = [
  { nome: 'Comercial', cor: '#3B5BDB' }, { nome: 'Operações', cor: '#7048E8' },
  { nome: 'Financeiro', cor: '#1C7ED6' }, { nome: 'Pessoas', cor: '#E64980' },
  { nome: 'Qualidade', cor: '#0CA678' }, { nome: 'TI', cor: '#5F3DC4' },
];

const USUARIOS = [
  { nome: 'Ana Ribeiro', cargo: 'Gerente Comercial', perfil: 'gestor', setor: 'Comercial' },
  { nome: 'Bruno Carvalho', cargo: 'Coordenador de Operações', perfil: 'gestor', setor: 'Operações' },
  { nome: 'Carla Mendes', cargo: 'Analista Financeira', perfil: 'membro', setor: 'Financeiro' },
  { nome: 'Diego Santos', cargo: 'Analista de RH', perfil: 'membro', setor: 'Pessoas' },
  { nome: 'Elisa Moura', cargo: 'Analista da Qualidade', perfil: 'membro', setor: 'Qualidade' },
  { nome: 'Fábio Lima', cargo: 'Diretor', perfil: 'leitor', setor: 'TI' },
] as const;

const OBJETIVOS: [number, string][] = [
  [1, 'Aumentar a receita recorrente'], [1, 'Reduzir custos operacionais'],
  [2, 'Encantar os clientes'], [2, 'Entregar no prazo combinado'],
  [3, 'Padronizar processos críticos'], [3, 'Reduzir retrabalho'],
  [4, 'Reter e desenvolver talentos'], [4, 'Fortalecer a cultura de indicadores'],
];

// [nome, referência, unidade, meta, setor, índice do objetivo, 8 resultados (jan–ago)]
const KPIS: [string, 'Maior Melhor' | 'Menor Melhor', '%' | 'número' | 'dias', number, string, number, number[]][] = [
  ['Taxa de Retrabalho', 'Menor Melhor', '%', 5, 'Operações', 5, [7.2, 6.8, 6.1, 5.6, 5.3, 4.9, 5.4, 6.3]],
  ['NPS de Clientes', 'Maior Melhor', 'número', 70, 'Comercial', 2, [58, 61, 66, 69, 72, 74, 71, 64]],
  ['Prazo Médio de Entrega', 'Menor Melhor', 'dias', 10, 'Operações', 3, [14, 13, 12, 11, 10.5, 9.8, 9.5, 10.6]],
  ['Turnover', 'Menor Melhor', '%', 3, 'Pessoas', 6, [3.4, 2.9, 3.1, 2.7, 2.5, 3.8, 2.8, 2.9]],
  ['Eficiência dos Projetos de Melhoria', 'Maior Melhor', '%', 70, 'Qualidade', 7, [55, 60, 62, 66, 71, 68, 73, 52]],
];

const PLANOS: [string, string, string, number, string[]][] = [
  ['Reduzir Retrabalho na Operação', 'Retrabalho acima de 5% nos últimos meses', 'Operações', 0,
    ['Mapear causas do retrabalho', 'Treinar equipe no novo padrão', 'Criar checklist de inspeção', 'Revisar instruções de trabalho', 'Auditar 20 ordens por semana']],
  ['Recuperar NPS', 'NPS caiu para 64 em agosto', 'Comercial', 1,
    ['Ligar para clientes detratores', 'Revisar roteiro de atendimento', 'Criar pesquisa pós-entrega', 'Reunião mensal de feedback', 'Implantar canal de WhatsApp', 'Publicar melhorias aos clientes']],
  ['Encurtar Prazo de Entrega', 'Prazo médio acima de 10 dias', 'Operações', 2,
    ['Medir tempo de cada etapa', 'Eliminar gargalo na expedição', 'Negociar coleta diária', 'Ajustar estoque de segurança']],
  ['Programa de Retenção de Pessoas', 'Turnover acima de 3% em junho', 'Pessoas', 3,
    ['Pesquisa de clima', 'Plano de carreira por cargo', 'Revisão de benefícios', 'Entrevistas de desligamento', 'Programa de reconhecimento', 'Trilha de integração', 'Feedback trimestral']],
  ['Padronizar Processos da Qualidade', 'Processos sem padrão documentado', 'Qualidade', 4,
    ['Listar processos críticos', 'Escrever POPs', 'Validar POPs com as áreas', 'Treinar multiplicadores', 'Auditoria interna']],
  ['Implantar Rotina de Indicadores', 'Indicadores sem acompanhamento mensal', 'Qualidade', 4,
    ['Definir responsáveis por KPI', 'Agendar reunião mensal', 'Criar modelo de análise crítica', 'Primeira reunião de resultados', 'Revisar metas do ano', 'Divulgar painel para a equipe', 'Avaliar a rotina após 3 meses', 'Ajustar indicadores']],
];

// [nome, setor, impacto, esforço, nº de ações]
const PROJETOS: [string, string, NivelAB, NivelAB, number][] = [
  ['Novo site de vendas', 'Comercial', 'Alto', 'Alto', 5],
  ['Automação de propostas', 'Comercial', 'Alto', 'Baixo', 3],
  ['Implantação de ERP', 'TI', 'Alto', 'Alto', 6],
  ['Dashboard de vendas', 'TI', 'Alto', 'Baixo', 2],
  ['Reforma do almoxarifado', 'Operações', 'Baixo', 'Alto', 4],
  ['Etiquetas com QR Code', 'Operações', 'Alto', 'Baixo', 3],
  ['Programa de estágio', 'Pessoas', 'Baixo', 'Baixo', 2],
  ['Certificação ISO 9001', 'Qualidade', 'Alto', 'Alto', 6],
  ['Troca do sistema de ponto', 'Pessoas', 'Baixo', 'Alto', 3],
  ['Renegociação de contratos', 'Financeiro', 'Baixo', 'Baixo', 2],
];

const somaDias = (iso: string, dias: number) => {
  const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + dias); return hojeISO(d);
};

export async function carregarDadosExemplo() {
  // O banco também barra (cota LIMITE_EXEMPLO); aqui evita a carga pela metade e cobre o modo local.
  if ((await store.listar('setores')).some((x) => x.exemplo)) {
    throw new Error('Os dados de exemplo já foram carregados. Apague-os antes de carregar de novo.');
  }
  const hoje = hojeISO();
  const ano = new Date().getFullYear();

  // ---- Etapa 1: setores e usuários ----
  const setores: Record<string, string> = {};
  for (const s of SETORES) setores[s.nome] = (await store.inserir('setores', { ...s, exemplo: true })).id;

  const lista = USUARIOS.map((u, i) => ({
    nome: u.nome, cargo: u.cargo, perfil: u.perfil, setor_id: setores[u.setor],
    email: `${u.nome.split(' ')[0].toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')}${i}@exemplo.com.br`,
  }));
  const usuarios: Usuario[] = store.modo === 'supabase'
    ? await store.rpc<Usuario[]>('criar_usuarios_exemplo', { p_usuarios: lista })
    : await Promise.all(lista.map((u) => store.inserir('usuarios', { ...u, exemplo: true, assistente_concluido: true, ativo: true })));
  const pessoa = (i: number) => usuarios[i % usuarios.length].id;
  const pessoaDoSetor = (setor: string) => usuarios.find((u) => u.setor_id === setores[setor])?.id ?? pessoa(0);

  // ---- Etapa 2: 8 objetivos nas 4 perspectivas ----
  const perspectivas = (await store.listar('perspectivas')).sort((a, b) => a.ordem - b.ordem);
  const objetivos: string[] = [];
  for (const [i, [p, titulo]] of OBJETIVOS.entries()) {
    objetivos.push((await store.inserir('objetivos', {
      titulo, perspectiva_id: perspectivas[p - 1].id, responsavel_id: pessoa(i), ordem: i, exemplo: true,
    })).id);
  }

  // ---- Etapa 3: 5 KPIs com 8 meses lançados ----
  const kpis: string[] = [];
  for (const [nome, referencia, unidade, meta, setor, obj, resultados] of KPIS) {
    const k = await store.inserir('kpis', {
      nome, referencia, unidade, setor_id: setores[setor], objetivo_id: objetivos[obj],
      responsavel_id: pessoaDoSetor(setor), tolerancia_amarelo: 10, exemplo: true,
      formula: unidade === '%' ? 'Numerador ÷ Denominador × 100' : null, fonte: 'Sistema interno', coleta: 'Mensal',
    });
    kpis.push(k.id);
    for (const [m, r] of resultados.entries()) {
      await store.inserir('kpi_lancamentos', { kpi_id: k.id, ano, mes: m + 1, resultado_direto: r, meta });
    }
  }

  // ---- Etapa 4: 6 planos com 4 a 8 ações ----
  for (const [pi, [nome, problema, setor, kpiIdx, acoes]] of PLANOS.entries()) {
    const ini = await store.inserir('iniciativas', {
      tipo: 'plano', codigo: `PA${String(pi + 1).padStart(2, '0')}-EX`, nome,
      inicio: somaDias(hoje, -150 + pi * 20), fim: somaDias(hoje, 20 + pi * 25),
      resultado_esperado: 'Levar o KPI de volta à meta', objetivo_problema: problema, setor_id: setores[setor],
      responsavel_id: pessoaDoSetor(setor), apoio_id: pessoa(pi + 2),
      prioridade: pi % 3 === 0 ? 'Alta' : 'Média', report_gestao: pi < 3, exemplo: true,
    });
    await store.inserir('iniciativa_kpis', { iniciativa_id: ini.id, kpi_id: kpis[kpiIdx] });
    await store.inserir('iniciativa_objetivos', { iniciativa_id: ini.id, objetivo_id: objetivos[KPIS[kpiIdx][5]] });
    await criarAcoes(ini.id, acoes, pi, pessoa, hoje);
  }

  // ---- Etapa 5: 10 projetos cobrindo os 4 quadrantes ----
  for (const [i, [nome, setor, impacto, esforco, n]] of PROJETOS.entries()) {
    const ini = await store.inserir('iniciativas', {
      tipo: 'projeto', codigo: `P${String(i + 1).padStart(2, '0')}-EX`, nome, setor_id: setores[setor],
      responsavel_id: pessoaDoSetor(setor), apoio_id: pessoa(i + 1),
      prioridade: impacto === 'Alto' ? 'Alta' : 'Baixa', exemplo: true,
      inicio: somaDias(hoje, -60 + i * 3), fim: somaDias(hoje, -20 + i * 15 + n * 5),
      resultado_esperado: `${nome} entregue e em uso`,
    });
    // Cada projeto contribui com 1 ou 2 objetivos do mapa.
    await store.inserir('iniciativa_objetivos', { iniciativa_id: ini.id, objetivo_id: objetivos[i % objetivos.length] });
    if (i % 3 === 0) await store.inserir('iniciativa_objetivos', { iniciativa_id: ini.id, objetivo_id: objetivos[(i + 3) % objetivos.length] });
    await store.inserir('matriz', { iniciativa_id: ini.id, impacto, esforco, quadrante: quadrante(impacto, esforco) });
    if (nome === 'Implantação de ERP') await criarCronogramaErp(ini.id, ini.inicio!, pessoa, hoje);
    else await criarAcoes(ini.id, Array.from({ length: n }, (_, k) => `Etapa ${k + 1} do projeto`), i + 3, pessoa, hoje);
  }
}

/** Cronograma completo (estilo ProjectLibre): fases, subtarefas, marcos e antecessoras. */
const ERP: [nivel: number, nome: string, dias: number, antecessoras: number[]][] = [
  [0, 'Planejamento', 0, []],
  [1, 'Levantar processos atuais', 8, []],
  [1, 'Escolher fornecedor', 10, [2]],
  [1, 'Contrato assinado', 0, [3]],
  [0, 'Implantação', 0, []],
  [1, 'Parametrizar módulos', 15, [4]],
  [1, 'Migrar cadastros', 8, [4]],
  [1, 'Integrar com o financeiro', 6, [6]],
  [0, 'Entrada em produção', 0, []],
  [1, 'Treinar usuários', 5, [6]],
  [1, 'Teste integrado', 4, [7, 8]],
  [1, 'Virada (go-live)', 0, [10, 11]],
];
async function criarCronogramaErp(iniciativaId: string, inicio: string, pessoa: (i: number) => string, hoje: string) {
  const ids: string[] = []; const pais: string[] = [];
  for (const [i, [nivel, o_que, dias]] of ERP.entries()) {
    const t = await store.inserir('acoes', {
      iniciativa_id: iniciativaId, o_que, pai_id: nivel ? pais[pais.length - 1] : null, ordem: i,
      duracao_dias: dias, marco: nivel > 0 && dias === 0, responsavel_id: nivel ? pessoa(i) : null,
      inicio: proximoUtil(inicio), fim: fimPorDuracao(inicio, dias),
    });
    ids.push(t.id); if (!nivel) pais.push(t.id);
  }
  const deps: Dep[] = ERP.flatMap(([, , , ants], i) => ants.map((a) => ({ acao_id: ids[i], antecessora_id: ids[a - 1], tipo: 'TI' as const, defasagem_dias: 0 })));
  for (const d of deps) await store.inserir('acao_dependencias', d);
  const agora = await store.listar('acoes', { iniciativa_id: iniciativaId });
  const mov = reprogramar(agora, deps, inicio);
  const final = agora.map((a) => ({ ...a, ...(mov.get(a.id) ?? {}) }));
  for (const a of final) {
    if (!a.pai_id) continue; // tarefa-mãe: abaixo, pelo resumo das filhas
    const [status, pct_conclusao]: [AcaoStatus, number] = a.fim! < hoje ? ['Concluído', 100] : a.inicio! <= hoje ? ['Em Andamento', 40] : ['Não Iniciado', 0];
    Object.assign(a, { status, pct_conclusao });
    await store.atualizar('acoes', { id: a.id }, { inicio: a.inicio, fim: a.fim, status, pct_conclusao });
  }
  const arv = montarArvore(final); const por = new Map(arv.map((n) => [n.t.id, n]));
  for (const n of arv.filter((x) => x.mae)) {
    const r = resumoMae(n.t.id, por);
    await store.atualizar('acoes', { id: n.t.id }, { inicio: r.inicio, fim: r.fim, pct_conclusao: r.pct, status: r.pct >= 100 ? 'Concluído' : r.pct > 0 ? 'Em Andamento' : 'Não Iniciado' });
  }
}

/** Ações com datas em volta de hoje: algumas concluídas, em andamento, atrasadas e futuras. */
async function criarAcoes(iniciativaId: string, titulos: string[], semente: number, pessoa: (i: number) => string, hoje: string) {
  for (const [i, o_que] of titulos.entries()) {
    const fase = (i + semente) % 5;
    const inicio = somaDias(hoje, -60 + i * 12);
    const fim = somaDias(inicio, 20 + (i % 3) * 10);
    const [status, pct]: [AcaoStatus, number] =
      fase === 0 ? ['Concluído', 100] : fase === 1 ? ['Em Andamento', 60] : fase === 2 ? ['Em Andamento', 30]
      : fase === 3 ? ['Não Iniciado', 0] : ['Concluído', 100];
    await store.inserir('acoes', {
      iniciativa_id: iniciativaId, o_que, por_que: 'Atacar a causa do problema', responsavel_id: pessoa(i + semente),
      apoio_id: i % 2 ? pessoa(i + semente + 1) : null, inicio, fim, status, pct_conclusao: pct,
      conclusao: status === 'Concluído' ? fim : null, ordem: i,
    });
  }
}

export async function apagarDadosExemplo() {
  if (store.modo === 'supabase') return void (await store.rpc('apagar_dados_exemplo'));
  // Modo local: apaga pais marcados e os filhos ligados a eles.
  const inis = (await store.listar('iniciativas')).filter((i) => i.exemplo).map((i) => i.id);
  const kpis = (await store.listar('kpis')).filter((k) => k.exemplo).map((k) => k.id);
  for (const id of inis) {
    await store.remover('acoes', { iniciativa_id: id });
    await store.remover('matriz', { iniciativa_id: id });
    await store.remover('iniciativa_kpis', { iniciativa_id: id });
    await store.remover('iniciativa_objetivos', { iniciativa_id: id });
  }
  for (const id of kpis) await store.remover('kpi_lancamentos', { kpi_id: id });
  await store.rpc('apagar_dados_exemplo');
}
