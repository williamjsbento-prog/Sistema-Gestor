import { store } from '@/store';
import { proximoCodigo } from '@/domain/projetos';
import type { Ferramenta } from '@/types/db';

/**
 * Transforma o resultado de uma análise (causas raiz, contramedidas) em um Plano de Ação:
 * cria o plano, uma tarefa por item, liga ao KPI da análise e guarda o vínculo na análise.
 */
export async function criarPlanoDaAnalise(f: Ferramenta, problema: string, tarefas: { o_que: string; por_que?: string; responsavel_id?: string | null; fim?: string | null }[], responsavel: string | null) {
  const codigos = (await store.listar('iniciativas')).map((i) => i.codigo);
  const plano = await store.inserir('iniciativas', {
    tipo: 'plano', codigo: proximoCodigo(codigos, 'PA'), nome: `Plano: ${f.titulo}`.slice(0, 200),
    objetivo_problema: problema || f.titulo, setor_id: f.setor_id, responsavel_id: f.responsavel_id ?? responsavel,
    observacoes: `Criado a partir da análise "${f.titulo}" no Estúdio Kaizen.`,
  });
  for (const [i, t] of tarefas.entries()) {
    await store.inserir('acoes', { iniciativa_id: plano.id, o_que: t.o_que.slice(0, 500), por_que: t.por_que || null, responsavel_id: t.responsavel_id ?? plano.responsavel_id, fim: t.fim ?? null, ordem: i });
  }
  if (f.kpi_id) await store.inserir('iniciativa_kpis', { iniciativa_id: plano.id, kpi_id: f.kpi_id }).catch(() => undefined);
  await store.atualizar('ferramentas', { id: f.id }, { iniciativa_id: plano.id });
  return plano.id;
}
