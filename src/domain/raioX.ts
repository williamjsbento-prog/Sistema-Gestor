/** Raio-X da Gestão (modelo S.I. v2): 8 perguntas em 7 áreas, escala de 1 a 5, de 15 a 20 minutos (docs/modelo-diagnostico-si.md).
 *  Cada pergunta reúne vários pontos da área; "observar" lista o que conferir na conversa antes de escolher a nota. */
export interface PerguntaRaioX { codigo: string; texto: string; n1: string; n3: string; n5: string; observar: string[] }
export interface AreaRaioX { codigo: string; nome: string; perguntas: PerguntaRaioX[]; melhorias: string }

const q = (codigo: string, texto: string, n1: string, n3: string, n5: string, observar: string[]): PerguntaRaioX => ({ codigo, texto, n1, n3, n5, observar });

export const AREAS_RAIOX: AreaRaioX[] = [
  { codigo: 'E', nome: 'Estratégia e Liderança', melhorias: 'Mapa estratégico (Missão, Visão e objetivos), metas anuais com plano, rotina de reunião com ata, papéis dos sócios.', perguntas: [
    q('E1', 'A empresa tem metas claras e acompanha se estão sendo cumpridas?',
      'Não há metas escritas; as decisões são pelo "feeling" do dono e reunião só quando dá problema.',
      'Há metas do ano conhecidas pelos sócios; algumas viram plano e há reunião, mas sem rotina fixa.',
      'Metas de 1 a 3 anos conhecidas pela equipe, cada uma com plano e responsável, reunião com pauta, números e ata; sócios alinhados.',
      ['Metas escritas e conhecidas', 'Metas viram planos com responsável', 'Reunião de acompanhamento com rotina', 'Decisões com números', 'Sócios alinhados']),
  ] },
  { codigo: 'F', nome: 'Finanças', melhorias: 'Separar as contas, fluxo de caixa, contas a pagar e a receber, DRE gerencial, custo e formação de preço.', perguntas: [
    q('F1', 'O dinheiro da empresa é controlado no dia a dia?',
      'Contas pessoais e da empresa misturadas; olhamos só o saldo do banco; contas a pagar e receber de cabeça.',
      'Contas separadas, planilha de caixa atualizada de vez em quando e atrasos frequentes nos recebimentos.',
      'Contas totalmente separadas com pró-labore, fluxo de caixa diário com previsão de 90 dias e cobrança ativa.',
      ['Contas pessoais e da empresa separadas', 'Fluxo de caixa com previsão', 'Contas a pagar e a receber', 'Inadimplência']),
    q('F2', 'A empresa sabe se dá lucro e quanto custa o que vende?',
      'Não sabemos se dá lucro; o preço é pela concorrência ou no "chute".',
      'Temos uma ideia do lucro pelo saldo no fim do mês e conhecemos os custos principais.',
      'DRE mensal com margem por produto ou serviço e preço formado a partir do custo completo.',
      ['Resultado mensal (DRE)', 'Margem por produto ou serviço', 'Custo completo', 'Formação de preço']),
  ] },
  { codigo: 'C', nome: 'Comercial e Marketing', melhorias: 'Perfil de cliente ideal, funil de vendas, meta comercial, retorno de orçamentos, calendário de marketing.', perguntas: [
    q('C1', 'A empresa sabe para quem vende e de onde vêm as vendas?',
      'Vendemos para quem aparecer, sem meta; orçamentos enviados ficam sem retorno; posts quando lembramos.',
      'Sabemos o perfil e os canais principais, há meta mensal de faturamento e às vezes retornamos os orçamentos.',
      'Cliente ideal definido, cada canal medido, meta e funil por vendedor, todo orçamento com retorno e marketing com calendário.',
      ['Cliente ideal', 'Canais medidos (indicação, Instagram…)', 'Meta e funil de vendas', 'Retorno de orçamentos', 'Marketing constante']),
  ] },
  { codigo: 'A', nome: 'Clientes e Atendimento', melhorias: 'Pesquisa NPS, registro de reclamações (Não Conformidades), padrão de atendimento, cadastro de clientes.', perguntas: [
    q('A1', 'A empresa sabe se o cliente está satisfeito e trata as reclamações?',
      'Só sabemos quando o cliente reclama; cada um atende do seu jeito e o cadastro está no WhatsApp.',
      'Perguntamos de vez em quando, resolvemos as reclamações sem registro e há uma planilha de clientes.',
      'Pesquisa periódica (NPS), toda reclamação registrada e tratada, atendimento padronizado e retenção medida.',
      ['Pesquisa de satisfação (NPS)', 'Registro e tratamento de reclamações', 'Padrão de atendimento', 'Clientes perdidos', 'Cadastro de clientes']),
  ] },
  { codigo: 'P', nome: 'Processos e Operação', melhorias: 'Mapear processos, procedimentos (Documentos), Kaizen e 5 Porquês para o retrabalho, indicador de prazo, controle de estoque.', perguntas: [
    q('P1', 'O trabalho segue um padrão e os prazos são cumpridos?',
      'Cada um faz do seu jeito, o retrabalho ninguém mede, aceitamos tudo e atrasamos com frequência.',
      'As atividades principais estão descritas, sabemos onde há retrabalho e cumprimos a maioria dos prazos.',
      'Procedimentos escritos e seguidos, retrabalho e prazo medidos e melhorados, capacidade e compras planejadas.',
      ['Procedimentos escritos', 'Retrabalho e desperdício', 'Capacidade de atendimento', 'Prazos cumpridos', 'Fornecedores e estoque']),
  ] },
  { codigo: 'G', nome: 'Pessoas', melhorias: 'Descrição de cargos, organograma, plano de treinamento, avaliação de desempenho, rotina de comunicação.', perguntas: [
    q('G1', 'Cada pessoa sabe o que fazer, é treinada e acompanhada?',
      'Todo mundo faz tudo, aprende fazendo, não há avaliação e as informações se perdem.',
      'Funções combinadas de boca, treinamento na entrada, conversa de vez em quando e grupo de WhatsApp.',
      'Cargos escritos, plano de treinamento, avaliação periódica com feedback, reunião de equipe e rotatividade medida.',
      ['Responsabilidades claras', 'Integração e treinamento', 'Avaliação e feedback', 'Comunicação interna', 'Rotatividade']),
  ] },
  { codigo: 'T', nome: 'Informação e Tecnologia', melhorias: 'Fonte oficial de cada dado, painel de KPIs, backup, revisão de acessos e LGPD, automações simples.', perguntas: [
    q('T1', 'Os números são confiáveis e acompanhados em indicadores?',
      'Informação espalhada em papel e WhatsApp, cada relatório dá um número, sem indicadores nem backup.',
      'Planilhas e algum sistema, números confiáveis na maior parte, alguns indicadores e cópia de vez em quando.',
      'Uma fonte oficial para cada dado, painel de indicadores com metas visto todo mês, backup automático e LGPD atendida.',
      ['Onde ficam as informações', 'Confiança nos números', 'Painel de indicadores', 'Backup e LGPD', 'Automação']),
  ] },
];

export const PERGUNTAS_RAIOX = AREAS_RAIOX.flatMap((a) => a.perguntas.map((p) => ({ ...p, area: a.codigo })));
export const TOTAL_PERGUNTAS = PERGUNTAS_RAIOX.length;
const CODIGOS = new Set(PERGUNTAS_RAIOX.map((p) => p.codigo));
export const NIVEIS = ['', 'Não existe', 'Começando', 'Organizado', 'Controlado', 'Referência'] as const;
/** Sem evidência, a resposta vale no máximo 3 (o banco também confere). */
export const NOTA_MAX_SEM_EVIDENCIA = 3;

type Resp = { pergunta: string; nota: number };

/** Média da área (1 a 5) e percentual (média × 20). Nulo se nenhuma pergunta foi respondida. */
export function resultadoArea(area: string, respostas: Resp[]) {
  const da = respostas.filter((r) => r.pergunta.startsWith(area) && r.nota >= 1 && CODIGOS.has(r.pergunta));
  if (!da.length) return null;
  const media = da.reduce((s, r) => s + r.nota, 0) / da.length;
  return { media, pct: Math.round(media * 20), respondidas: da.length };
}

/** Frase do relatório pelas faixas do modelo. */
export function leituraPct(pct: number) {
  if (pct <= 35) return 'Não existe';
  if (pct <= 55) return 'Começando';
  if (pct <= 75) return 'Organizado';
  if (pct <= 90) return 'Controlado';
  return 'Referência';
}

/** Resumo do diagnóstico: por área, geral, pontos fortes e prioridades (5 − nota) × peso.
 *  Respostas de perguntas que não existem mais no modelo (versão de 35 perguntas) são ignoradas. */
export function resumoRaioX(respostas: Resp[], pesos: Record<string, number> = {}) {
  const areas = AREAS_RAIOX.map((a) => ({ codigo: a.codigo, nome: a.nome, r: resultadoArea(a.codigo, respostas) }));
  const com = areas.filter((a) => a.r);
  const geral = com.length ? Math.round(com.reduce((s, a) => s + a.r!.pct, 0) / com.length) : null;
  const notas = respostas.filter((r) => r.nota >= 1).map((r) => {
    const p = PERGUNTAS_RAIOX.find((x) => x.codigo === r.pergunta);
    const peso = Math.min(3, Math.max(1, pesos[r.pergunta[0]] ?? 1));
    return p ? { ...p, nota: r.nota, peso, prioridade: (5 - r.nota) * peso } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const ordemModelo = (c: string) => PERGUNTAS_RAIOX.findIndex((x) => x.codigo === c);
  const prioridades = notas.filter((n) => n.prioridade > 0)
    .sort((a, b) => b.prioridade - a.prioridade || a.nota - b.nota || ordemModelo(a.codigo) - ordemModelo(b.codigo)).slice(0, 4);
  const fortes = notas.filter((n) => n.nota >= 4)
    .sort((a, b) => b.nota - a.nota || ordemModelo(a.codigo) - ordemModelo(b.codigo)).slice(0, 3);
  return { areas, geral, prioridades, fortes, respondidas: notas.length };
}

// ---------- Análise SWOT ----------
export type QuadranteSwot = 'forcas' | 'fraquezas' | 'oportunidades' | 'ameacas';
export type Swot = Partial<Record<QuadranteSwot, string>>;
export const QUADRANTES_SWOT: { id: QuadranteSwot; titulo: string; dica: string; cor: string }[] = [
  { id: 'forcas', titulo: 'Forças', dica: 'O que a empresa faz bem e a diferencia (interno).', cor: 'border-green-300 bg-green-50' },
  { id: 'fraquezas', titulo: 'Fraquezas', dica: 'O que atrapalha ou falta dentro da empresa (interno).', cor: 'border-red-300 bg-red-50' },
  { id: 'oportunidades', titulo: 'Oportunidades', dica: 'O que o mercado oferece e a empresa pode aproveitar (externo).', cor: 'border-blue-300 bg-blue-50' },
  { id: 'ameacas', titulo: 'Ameaças', dica: 'Concorrência, leis, economia, tecnologia: o que pode prejudicar (externo).', cor: 'border-amber-300 bg-amber-50' },
];
/** Ponto de partida para a SWOT: notas 4–5 viram forças e notas 1–2 viram fraquezas (uma linha por item). */
export function swotSugerida(respostas: Resp[]) {
  const linha = (r: Resp) => {
    const p = PERGUNTAS_RAIOX.find((x) => x.codigo === r.pergunta);
    const a = AREAS_RAIOX.find((x) => x.codigo === p?.area);
    return p && a ? `${a.nome}: ${r.nota >= 4 ? p.n5 : p.n1}` : null;
  };
  const lista = (f: (r: Resp) => boolean) => respostas.filter(f).map(linha).filter(Boolean).join('\n');
  return { forcas: lista((r) => r.nota >= 4), fraquezas: lista((r) => r.nota >= 1 && r.nota <= 2) };
}
