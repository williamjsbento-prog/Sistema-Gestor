/**
 * Regras do módulo de Projetos (portfólio, Gantt, Kanban e pontos de atenção).
 * Funções puras: `hoje` sempre entra como parâmetro.
 */
import type { Acao, Iniciativa, Prioridade, Referencia } from '@/types/db';
import {
  acoesValidas, diasEntre, inicioIniciativa, pctConclusao, statusPrazoAcao, terminoIniciativa, type Farol, type Quadrante,
} from './calc';

type AcaoP = Pick<Acao, 'status' | 'pct_conclusao' | 'fim' | 'inicio'> & { id?: string; pai_id?: string | null };

/** Tarefas-mãe do cronograma só agrupam: as contas usam as tarefas que se executam. */
export function semMaes<T extends AcaoP>(acoes: T[]): T[] {
  const maes = new Set(acoes.map((a) => a.pai_id).filter(Boolean));
  return maes.size ? acoes.filter((a) => !a.id || !maes.has(a.id)) : acoes;
}
type IniP = Pick<Iniciativa, 'status_manual' | 'inicio' | 'fim'>;

// ---------- Etapa (colunas do Kanban) ----------
export const ETAPAS = ['Não iniciado', 'Em andamento', 'Concluído', 'Cancelado'] as const;
export type Etapa = (typeof ETAPAS)[number];

/** Etapa do projeto, calculada pelas ações (só "Cancelado" é manual). */
export function etapaProjeto(ini: Pick<Iniciativa, 'status_manual'>, acoes: AcaoP[]): Etapa {
  if (ini.status_manual === 'cancelado') return 'Cancelado';
  const v = acoesValidas(acoes);
  if (v.length && pctConclusao(acoes) >= 100) return 'Concluído';
  if (v.some((a) => a.status !== 'Não Iniciado' || a.pct_conclusao > 0)) return 'Em andamento';
  return 'Não iniciado';
}

// ---------- Período e prazo ----------
/** Datas planejadas do projeto; sem elas, as datas das ações. */
export function periodoProjeto(ini: IniP, acoes: AcaoP[]) {
  return { inicio: ini.inicio ?? inicioIniciativa(acoes), fim: ini.fim ?? terminoIniciativa(acoes) };
}

export type PrazoProjeto = 'Concluído' | 'Atrasado' | 'Atenção' | 'No prazo' | 'Sem data';
export const DIAS_ATENCAO = 15;

export function prazoProjeto(ini: IniP, acoes: AcaoP[], hoje: string, diasAtencao = DIAS_ATENCAO): PrazoProjeto {
  const etapa = etapaProjeto(ini, acoes);
  if (etapa === 'Concluído' || etapa === 'Cancelado') return 'Concluído';
  const { fim } = periodoProjeto(ini, acoes);
  if (!fim) return 'Sem data';
  if (fim < hoje) return 'Atrasado';
  return diasEntre(hoje, fim) <= diasAtencao ? 'Atenção' : 'No prazo';
}

/** % do tempo planejado que já passou (0–100), ou null sem datas. */
export function pctTempo(inicio: string | null, fim: string | null, hoje: string): number | null {
  if (!inicio || !fim) return null;
  const total = diasEntre(inicio, fim);
  if (total <= 0) return hoje >= fim ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round((diasEntre(inicio, hoje) / total) * 100)));
}

// ---------- Matriz → prioridade ----------
export function prioridadeDoQuadrante(q: Quadrante): Prioridade {
  return q === 'Rápido Ganho' || q === 'Alta Prioridade' ? 'Alta' : 'Baixa';
}

/** Próximo código livre no padrão P001, P002… (ignora códigos fora do padrão). */
export function proximoCodigo(codigos: string[], prefixo = 'P'): string {
  const re = new RegExp(`^${prefixo}(\\d+)$`);
  const n = Math.max(0, ...codigos.map((c) => Number(re.exec(c)?.[1] ?? 0)));
  return `${prefixo}${String(n + 1).padStart(3, '0')}`;
}

// ---------- Resumo de um projeto ----------
export interface ResumoProjeto {
  pct: number; etapa: Etapa; prazo: PrazoProjeto; inicio: string | null; fim: string | null;
  nAcoes: number; concluidas: number; atrasadas: number; pctTempo: number | null;
}
export function resumoProjeto(ini: IniP, todas: AcaoP[], hoje: string): ResumoProjeto {
  const acoes = semMaes(todas);
  const v = acoesValidas(acoes);
  const { inicio, fim } = periodoProjeto(ini, acoes);
  return {
    pct: pctConclusao(acoes), etapa: etapaProjeto(ini, acoes), prazo: prazoProjeto(ini, acoes, hoje),
    inicio, fim, nAcoes: v.length,
    concluidas: v.filter((a) => a.status === 'Concluído' || a.pct_conclusao >= 100).length,
    atrasadas: v.filter((a) => statusPrazoAcao(a, hoje) === 'Fora Previsto').length,
    pctTempo: pctTempo(inicio, fim, hoje),
  };
}

// ---------- Kanban: o que acontece ao arrastar ----------
export type Transicao =
  | { tipo: 'bloqueado'; motivo: string }
  | { tipo: 'ok'; confirmar?: string; statusManual?: null | 'cancelado'; concluirAcoes?: boolean; iniciarAcao?: boolean };

/**
 * Regras ao mover um card. "Em andamento" e "Concluído" vêm das ações, então mover para lá
 * mexe nas ações (com confirmação); voltar de Concluído exige reabrir uma ação.
 */
export function transicaoKanban(de: Etapa, para: Etapa, acoes: AcaoP[]): Transicao {
  if (de === para) return { tipo: 'bloqueado', motivo: '' };
  const v = acoesValidas(acoes);
  const abertas = v.filter((a) => a.status !== 'Concluído' && a.pct_conclusao < 100).length;
  if (para === 'Cancelado') return { tipo: 'ok', confirmar: 'Cancelar este projeto? As ações ficam como estão.', statusManual: 'cancelado' };

  // Sair de Cancelado: reativa e a etapa volta a ser calculada.
  const reativar = de === 'Cancelado' ? { statusManual: null } : {};
  const depois = de === 'Cancelado' ? etapaProjeto({ status_manual: null }, acoes) : de;
  if (depois === para) return { tipo: 'ok', ...reativar };

  if (para === 'Concluído') {
    if (!v.length) return { tipo: 'bloqueado', motivo: 'Cadastre ao menos uma ação antes de concluir o projeto.' };
    return { tipo: 'ok', ...reativar, concluirAcoes: true,
      confirmar: `Concluir o projeto marca ${abertas === 1 ? 'a ação em aberto' : `as ${abertas} ações em aberto`} como concluída${abertas === 1 ? '' : 's'}. Continuar?` };
  }
  if (depois === 'Concluído') return { tipo: 'bloqueado', motivo: 'Para reabrir o projeto, reabra uma das ações dele.' };
  if (para === 'Em andamento') {
    if (!v.some((a) => a.status === 'Não Iniciado')) return { tipo: 'bloqueado', motivo: 'Cadastre uma ação para iniciar o projeto.' };
    return { tipo: 'ok', ...reativar, iniciarAcao: true, confirmar: 'Iniciar o projeto coloca a primeira ação "Em Andamento". Continuar?' };
  }
  return { tipo: 'bloqueado', motivo: 'O projeto já começou: o andamento vem das ações.' };
}

// ---------- Pontos de atenção ----------
export interface ProjetoAtencao {
  id: string; nome: string; responsavel_id: string | null; atualizado_em: string; resumo: ResumoProjeto;
}
export interface GrupoAtencao { id: string; titulo: string; explicacao: string; itens: { id: string; detalhe: string }[] }

export function pontosAtencao(projetos: ProjetoAtencao[], hoje: string, nomePessoa: (id: string | null) => string): GrupoAtencao[] {
  const abertos = projetos.filter((p) => p.resumo.etapa === 'Não iniciado' || p.resumo.etapa === 'Em andamento');
  const grupos: GrupoAtencao[] = [
    { id: 'atrasados', titulo: 'Projetos atrasados', explicacao: 'O término planejado já passou.',
      itens: abertos.filter((p) => p.resumo.prazo === 'Atrasado').map((p) => ({ id: p.id, detalhe: `${diasEntre(p.resumo.fim!, hoje)} dias após o término` })) },
    { id: 'prazo', titulo: 'Prazo próximo', explicacao: `Terminam em até ${DIAS_ATENCAO} dias.`,
      itens: abertos.filter((p) => p.resumo.prazo === 'Atenção').map((p) => ({ id: p.id, detalhe: `${diasEntre(hoje, p.resumo.fim!)} dias para o término · ${p.resumo.pct}%` })) },
    { id: 'ritmo', titulo: 'Avanço abaixo do tempo', explicacao: 'Já passou mais da metade do prazo e o % está 25 pontos ou mais atrás do tempo.',
      itens: abertos.filter((p) => p.resumo.pctTempo !== null && p.resumo.pctTempo >= 50 && p.resumo.pct <= p.resumo.pctTempo - 25)
        .map((p) => ({ id: p.id, detalhe: `${p.resumo.pct}% feito com ${p.resumo.pctTempo}% do tempo` })) },
    { id: 'acoes', titulo: 'Com ações atrasadas', explicacao: 'Ações fora do prazo previsto.',
      itens: abertos.filter((p) => p.resumo.atrasadas > 0).map((p) => ({ id: p.id, detalhe: `${p.resumo.atrasadas} de ${p.resumo.nAcoes} ações` })) },
    { id: 'parados', titulo: 'Sem atualização há 30 dias', explicacao: 'Nenhuma ação mudou nos últimos 30 dias.',
      itens: abertos.filter((p) => diasEntre(p.atualizado_em.slice(0, 10), hoje) > 30)
        .map((p) => ({ id: p.id, detalhe: `${diasEntre(p.atualizado_em.slice(0, 10), hoje)} dias parado` })) },
  ];
  // Concentração: alguém responde por 3+ projetos abertos e por mais de 30% deles.
  const porPessoa = new Map<string, ProjetoAtencao[]>();
  for (const p of abertos) if (p.responsavel_id) porPessoa.set(p.responsavel_id, [...(porPessoa.get(p.responsavel_id) ?? []), p]);
  const concentrados = [...porPessoa.entries()].filter(([, ps]) => ps.length >= 3 && ps.length / abertos.length > 0.3);
  grupos.push({ id: 'concentracao', titulo: 'Concentração de responsável', explicacao: 'Uma pessoa responde por mais de 30% dos projetos em aberto.',
    itens: concentrados.flatMap(([pessoa, ps]) => ps.map((p) => ({ id: p.id, detalhe: `${nomePessoa(pessoa)}: ${ps.length} projetos` }))) });
  return grupos.filter((g) => g.itens.length);
}

// ---------- Mapa estratégico ----------
/** Avanço de um objetivo = média do % dos projetos ligados que não estão cancelados. */
export function avancoObjetivo(resumos: Pick<ResumoProjeto, 'pct' | 'etapa'>[]): number | null {
  const v = resumos.filter((r) => r.etapa !== 'Cancelado');
  return v.length ? Math.round(v.reduce((s, r) => s + r.pct, 0) / v.length) : null;
}

/** Evita setas duplicadas, invertidas em ciclo direto ou de um objetivo para ele mesmo. */
export function podeLigar(origem: string, destino: string, relacoes: { origem_id: string; destino_id: string }[]): string | null {
  if (origem === destino) return 'Escolha outro objetivo como destino.';
  if (relacoes.some((r) => r.origem_id === origem && r.destino_id === destino)) return 'Essa seta já existe.';
  if (relacoes.some((r) => r.origem_id === destino && r.destino_id === origem)) return 'Já existe a seta no sentido contrário.';
  return null;
}

// ---------- Cruzamento KPI × Plano de ação ----------
export type SituacaoKpiPlano = 'Sem dados' | 'Na meta' | 'Plano em andamento' | 'Plano concluído sem efeito' | 'Sem plano';
export const ORDEM_SITUACAO: SituacaoKpiPlano[] = ['Sem plano', 'Plano concluído sem efeito', 'Plano em andamento', 'Na meta', 'Sem dados'];

/** O que fazer com cada KPI, olhando o farol e os planos ligados a ele. */
export function situacaoKpiPlano(farol: Farol, planos: { etapa: Etapa }[]): SituacaoKpiPlano {
  if (farol === 'cinza') return 'Sem dados';
  if (farol === 'verde') return 'Na meta';
  if (planos.some((p) => p.etapa === 'Não iniciado' || p.etapa === 'Em andamento')) return 'Plano em andamento';
  if (planos.some((p) => p.etapa === 'Concluído')) return 'Plano concluído sem efeito';
  return 'Sem plano';
}

/**
 * Efeito do plano no KPI: média dos (até 3) meses antes do início × média dos meses desde o início.
 * `melhorou` respeita a referência (Maior/Menor Melhor). null quando falta dado de um dos lados.
 */
export function efeitoPlano(
  serie: { ano: number; mes: number; resultado: number | null }[], inicio: string | null, referencia: Referencia,
) {
  if (!inicio) return { antes: null, depois: null, melhorou: null as boolean | null };
  const marco = Number(inicio.slice(0, 4)) * 12 + Number(inicio.slice(5, 7)) - 1;
  const comValor = serie.filter((s) => s.resultado !== null).sort((a, b) => a.ano * 12 + a.mes - (b.ano * 12 + b.mes));
  const idx = (s: { ano: number; mes: number }) => s.ano * 12 + s.mes - 1;
  const antes = comValor.filter((s) => idx(s) < marco).slice(-3).map((s) => s.resultado as number);
  const depois = comValor.filter((s) => idx(s) >= marco).map((s) => s.resultado as number);
  const m = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const a = m(antes), d = m(depois);
  return { antes: a, depois: d, melhorou: a === null || d === null || a === d ? (a !== null && d !== null ? false : null) : referencia === 'Maior Melhor' ? d > a : d < a };
}
