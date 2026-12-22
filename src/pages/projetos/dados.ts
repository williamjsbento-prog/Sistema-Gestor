import { createContext, useContext, useMemo } from 'react';
import { useTabela } from '@/hooks/useTabela';
import { hojeISO } from '@/domain/calc';
import { resumoProjeto, type ResumoProjeto } from '@/domain/projetos';
import { store } from '@/store';
import { mensagemErroPlano } from '@/domain/planos';
import type { Acao, Iniciativa, Matriz } from '@/types/db';

export interface LinhaProjeto {
  p: Iniciativa; r: ResumoProjeto; acoes: Acao[]; m?: Matriz; objetivos: string[]; kpis: string[];
}

// ---------- Um mesmo módulo para Projetos e Planos de Ação ----------
export type TipoModulo = 'projeto' | 'plano';
export const CONFIG_MODULO = {
  projeto: {
    tipo: 'projeto' as const, rota: '/projetos', titulo: 'Projetos', subtitulo: 'Portfólio de projetos ligados ao mapa estratégico',
    singular: 'projeto', artigo: 'o', novo: 'Novo projeto', prefixo: 'P', tarefas: 'Ações', tarefa: 'ação',
    rotuloObjetivo: 'Objetivo do projeto', dicaObjetivo: 'Que problema resolve ou que oportunidade aproveita?',
    rotuloResultado: 'Resultado esperado', temMatriz: true,
    vazio: 'Cadastre projetos com datas, responsáveis e ações, priorize pela matriz Impacto × Esforço e ligue cada um aos objetivos do mapa estratégico.',
  },
  plano: {
    tipo: 'plano' as const, rota: '/planos', titulo: 'Planos de Ação', subtitulo: 'Planos e tarefas ligados aos KPIs e ao mapa estratégico',
    singular: 'plano', artigo: 'o', novo: 'Novo plano', prefixo: 'PA', tarefas: 'Tarefas', tarefa: 'tarefa',
    rotuloObjetivo: 'Problema ou oportunidade', dicaObjetivo: 'O que está acontecendo? Qual KPI está fora da meta?',
    rotuloResultado: 'Meta do plano', temMatriz: false,
    vazio: 'Um plano de ação reúne as tarefas para resolver um problema ou levar um KPI de volta à meta. Ligue-o aos KPIs e ao mapa estratégico.',
  },
};
export type ConfigModulo = (typeof CONFIG_MODULO)[TipoModulo];
export const ContextoModulo = createContext<TipoModulo>('projeto');
export const useModulo = (): ConfigModulo => CONFIG_MODULO[useContext(ContextoModulo)];
/** Rota do detalhe de qualquer iniciativa. */
export const rotaDe = (i: Pick<Iniciativa, 'id' | 'tipo'>) => `${i.tipo === 'plano' ? '/planos' : '/projetos'}/${i.id}`;

/**
 * Iniciativas com resumo calculado, ações, matriz, objetivos e KPIs ligados.
 * `tipo` vem do módulo aberto (Projetos ou Planos); 'todos' junta os dois (mapa estratégico).
 */
export function useProjetos({ incluirArquivados = false, tipo }: { incluirArquivados?: boolean; tipo?: TipoModulo | 'todos' } = {}) {
  const doContexto = useContext(ContextoModulo);
  const t = tipo ?? doContexto;
  const { dados: inis, carregando } = useTabela('iniciativas');
  const { dados: acoes } = useTabela('acoes');
  const { dados: matriz } = useTabela('matriz');
  const { dados: links } = useTabela('iniciativa_objetivos');
  const { dados: liKpis } = useTabela('iniciativa_kpis');
  const hoje = hojeISO();

  const linhas = useMemo<LinhaProjeto[]>(() => inis
    .filter((i) => (t === 'todos' || (t === 'plano' ? i.tipo === 'plano' : i.tipo !== 'plano')) && (incluirArquivados || !i.arquivado))
    .map((p) => {
      const as = acoes.filter((a) => a.iniciativa_id === p.id).sort((a, b) => a.ordem - b.ordem);
      return {
        p, acoes: as, r: resumoProjeto(p, as, hoje), m: matriz.find((m) => m.iniciativa_id === p.id),
        objetivos: links.filter((l) => l.iniciativa_id === p.id).map((l) => l.objetivo_id),
        kpis: liKpis.filter((l) => l.iniciativa_id === p.id).map((l) => l.kpi_id),
      };
    })
    .sort((a, b) => a.p.codigo.localeCompare(b.p.codigo, 'pt-BR', { numeric: true })),
  [inis, acoes, matriz, links, liKpis, incluirArquivados, hoje, t]);

  return { linhas, carregando, todasIniciativas: inis, acoes, links, hoje };
}

/** Mensagem amigável para erros do banco (limite de plano, permissão). */
export function textoErro(e: unknown): string {
  const msg = (e as Error)?.message ?? String(e);
  if (/row-level security|42501|permission denied/i.test(msg)) return 'Você não tem permissão para isso.';
  return mensagemErroPlano(msg) ?? msg;
}

/** Liga/desliga objetivos de um projeto deixando exatamente `ids`. */
export async function sincronizarObjetivos(iniciativaId: string, atuais: string[], ids: string[]) {
  for (const o of atuais.filter((x) => !ids.includes(x))) await store.remover('iniciativa_objetivos', { iniciativa_id: iniciativaId, objetivo_id: o });
  for (const o of ids.filter((x) => !atuais.includes(x))) await store.inserir('iniciativa_objetivos', { iniciativa_id: iniciativaId, objetivo_id: o });
}
/** Liga/desliga KPIs (o Essencial permite 1 por plano; o banco confere). */
export async function sincronizarKpis(iniciativaId: string, atuais: string[], ids: string[]) {
  for (const k of atuais.filter((x) => !ids.includes(x))) await store.remover('iniciativa_kpis', { iniciativa_id: iniciativaId, kpi_id: k });
  for (const k of ids.filter((x) => !atuais.includes(x))) await store.inserir('iniciativa_kpis', { iniciativa_id: iniciativaId, kpi_id: k });
}

export const COR_ETAPA: Record<string, string> = {
  'Não iniciado': '#ADB5BD', 'Em andamento': '#3B5BDB', 'Concluído': '#12B886', 'Cancelado': '#868E96',
};
export const COR_PRAZO: Record<string, string> = {
  'Atrasado': '#E03131', 'Atenção': '#F59F00', 'No prazo': '#3B5BDB', 'Concluído': '#12B886', 'Sem data': '#ADB5BD',
};
