/** Planos de assinatura, limites e recursos travados. Espelho de 0003_funcoes.sql. */
import type { Plano } from '@/types/db';

export const PLANOS: Record<Plano, { nome: string; preco: string; cor: string }> = {
  essencial: { nome: 'Essencial', preco: 'R$ 29,90/mês', cor: '#3B5BDB' },
  profissional: { nome: 'Profissional', preco: 'R$ 59,90/mês', cor: '#7048E8' },
};

export type Recurso = 'usuarios' | 'setores' | 'objetivos' | 'kpis' | 'planos' | 'projetos' | 'kpisPorPlano';

export const LIMITES: Record<Plano, Record<Recurso, number>> = {
  essencial: { usuarios: 5, setores: 3, objetivos: 12, kpis: 15, planos: 20, projetos: 10, kpisPorPlano: 1 },
  profissional: { usuarios: 25, setores: Infinity, objetivos: Infinity, kpis: Infinity, planos: Infinity, projetos: Infinity, kpisPorPlano: Infinity },
};

export const NOME_RECURSO: Record<Recurso, string> = {
  usuarios: 'usuários', setores: 'setores', objetivos: 'objetivos', kpis: 'KPIs',
  planos: 'planos ativos', projetos: 'projetos ativos', kpisPorPlano: 'KPIs por plano',
};

/** Recursos que só existem no Profissional (mostram cadeado no Essencial). */
export type Funcionalidade =
  | 'analiseCritica' | 'matrizNotas' | 'setasMapa' | 'perspectivasExtras' | 'proposito'
  | 'perfisGestorLeitor' | 'painelPorSetor' | 'acao5w2h' | 'smartGuiado' | 'custosProjeto';

export const so_profissional: Record<Funcionalidade, string> = {
  analiseCritica: 'Análise crítica mensal do KPI',
  matrizNotas: 'Matriz com notas ponderadas',
  setasMapa: 'Setas de causa e efeito no mapa',
  perspectivasExtras: 'Renomear e adicionar perspectivas',
  proposito: 'Propósito',
  perfisGestorLeitor: 'Perfis Gestor e Leitor',
  painelPorSetor: 'Painel por setor e por responsável',
  acao5w2h: 'Onde, como e quanto nas ações',
  smartGuiado: 'Objetivo SMART guiado',
  custosProjeto: 'Investimento e custos do projeto',
};

export const temRecurso = (plano: Plano, _f: Funcionalidade) => plano === 'profissional';

export function dentroDoLimite(plano: Plano, recurso: Recurso, usados: number) {
  return usados < LIMITES[plano][recurso];
}

export function textoUso(plano: Plano, recurso: Recurso, usados: number) {
  const lim = LIMITES[plano][recurso];
  return lim === Infinity ? `${usados} ${NOME_RECURSO[recurso]}` : `${usados} de ${lim} ${NOME_RECURSO[recurso]}`;
}

/** Converte o erro do banco "LIMITE_PLANO:kpis:15" numa frase para o usuário. */
export function mensagemErroPlano(msg: string): string | null {
  const m = /LIMITE_PLANO:(\w+):(\d+)/.exec(msg);
  if (m) return `Seu plano permite até ${m[2]} ${NOME_RECURSO[m[1] as Recurso] ?? m[1]}. Disponível no Profissional.`;
  if (msg.includes('RECURSO_PROFISSIONAL')) return 'Disponível no Profissional.';
  return null;
}
