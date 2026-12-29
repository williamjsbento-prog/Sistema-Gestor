/**
 * Níveis de acesso (espelho da RLS em 0002_rls.sql).
 * A interface usa estas funções para ESCONDER botões; o banco é quem GARANTE.
 */
import type { Acao, Iniciativa, Kpi, Perfil, Usuario } from '@/types/db';

type Eu = Pick<Usuario, 'id' | 'perfil' | 'setor_id' | 'setores_geridos'>;

export const NOME_PERFIL: Record<Perfil, string> = {
  admin: 'Administrador', gestor: 'Gestor', membro: 'Membro', leitor: 'Leitor',
};

export const DESCRICAO_PERFIL: Record<Perfil, string> = {
  admin: 'Cuida de tudo: configurações, usuários, assinatura, estratégia e todos os planos e KPIs.',
  gestor: 'Cria e edita KPIs, planos e projetos do próprio setor.',
  membro: 'Atualiza as ações em que é responsável e lança os KPIs pelos quais responde.',
  leitor: 'Só consulta: vê estratégia, KPIs, planos, projetos e o painel.',
};

/** Tabela "Níveis de acesso" exibida em Configurações (somente leitura). */
export const TABELA_ACESSO: { acao: string; admin: string; gestor: string; membro: string; leitor: string }[] = [
  { acao: 'Configurações, usuários, logo, assinatura', admin: 'Sim', gestor: 'Não', membro: 'Não', leitor: 'Não' },
  { acao: 'Editar Missão, Visão, Valores e mapa', admin: 'Sim', gestor: 'Não', membro: 'Não', leitor: 'Não' },
  { acao: 'Criar e editar KPIs, planos e projetos', admin: 'Todos', gestor: 'Do seu setor', membro: 'Não', leitor: 'Não' },
  { acao: 'Lançar resultado de KPI', admin: 'Todos', gestor: 'Do seu setor', membro: 'Se for responsável', leitor: 'Não' },
  { acao: 'Editar ações', admin: 'Todas', gestor: 'Do seu setor', membro: 'As que é responsável', leitor: 'Não' },
  { acao: 'Criar documentos e revisões', admin: 'Sim', gestor: 'Sim', membro: 'Sim', leitor: 'Não' },
  { acao: 'Aprovar documentos', admin: 'Quando indicado', gestor: 'Quando indicado', membro: 'Quando indicado', leitor: 'Não' },
  { acao: 'Ver estratégia, KPIs, planos, projetos e painel', admin: 'Sim', gestor: 'Sim', membro: 'Sim', leitor: 'Sim' },
  { acao: 'Meu espaço', admin: 'Só o próprio', gestor: 'Só o próprio', membro: 'Só o próprio', leitor: 'Só o próprio' },
];

export const podeConfigurar = (eu: Eu) => eu.perfil === 'admin';
export const podeEditarEstrategia = (eu: Eu) => eu.perfil === 'admin';

/** Criar algo novo (KPI/plano/projeto): admin sempre; gestor no próprio setor e nas subclassificações dele. */
export const podeCriarNoSetor = (eu: Eu, setorId: string | null) =>
  eu.perfil === 'admin' || (eu.perfil === 'gestor' && !!setorId && (eu.setores_geridos ?? [eu.setor_id]).includes(setorId));

/** Mostrar o botão "+ Novo …" (gestor pode, desde que crie no próprio setor). */
export const podeCriarItens = (eu: Eu) => eu.perfil === 'admin' || eu.perfil === 'gestor';

export const podeEditarKpi = (eu: Eu, kpi: Pick<Kpi, 'setor_id'>) => podeCriarNoSetor(eu, kpi.setor_id);

export const podeLancarKpi = (eu: Eu, kpi: Pick<Kpi, 'setor_id' | 'responsavel_id'>) =>
  podeEditarKpi(eu, kpi) || (eu.perfil === 'membro' && kpi.responsavel_id === eu.id);

export const podeEditarIniciativa = (eu: Eu, ini: Pick<Iniciativa, 'setor_id'>) => podeCriarNoSetor(eu, ini.setor_id);

export const podeEditarAcao = (
  eu: Eu, acao: Pick<Acao, 'responsavel_id' | 'apoio_id'>, ini: Pick<Iniciativa, 'setor_id'>,
) => podeEditarIniciativa(eu, ini)
  || (eu.perfil === 'membro' && (acao.responsavel_id === eu.id || acao.apoio_id === eu.id));

/** Estúdio Kaizen: leitor só vê; edita quem criou a análise ou quem cuida do setor dela. */
export const podeCriarFerramenta = (eu: Eu) => eu.perfil !== 'leitor';
export const podeEditarFerramenta = (eu: Eu, f: { criado_por: string | null; setor_id: string | null }) =>
  eu.perfil !== 'leitor' && (f.criado_por === eu.id || podeCriarNoSetor(eu, f.setor_id));
/** Conteúdo da análise: o dono, ou qualquer pessoa (menos leitor) enquanto a sessão compartilhada estiver aberta. */
export const podeEditarConteudo = (eu: Eu, f: { criado_por: string | null; setor_id: string | null; sessao_aberta?: boolean }) =>
  podeEditarFerramenta(eu, f) || (!!f.sessao_aberta && eu.perfil !== 'leitor');

/** Não conformidades: qualquer um (menos leitor) registra; trata quem cuida do setor, o responsável,
 *  ou quem registrou enquanto está aberta (igual a pode_editar_nc no banco). */
export const podeRegistrarNc = (eu: Eu) => eu.perfil !== 'leitor';
export const podeEditarNc = (eu: Eu, n: { registrado_por: string | null; responsavel_id: string | null; setor_id: string | null; status: string }) =>
  eu.perfil !== 'leitor' && (podeCriarNoSetor(eu, n.setor_id) || n.responsavel_id === eu.id || (n.registrado_por === eu.id && n.status === 'aberta'));
export const podeEncerrarNc = (eu: Eu, n: { responsavel_id: string | null; setor_id: string | null }) =>
  eu.perfil !== 'leitor' && (podeCriarNoSetor(eu, n.setor_id) || n.responsavel_id === eu.id);

/** Documentos: responsável, autor ou quem cuida do setor (igual a pode_editar_documento no banco). */
export const podeCriarDocumento = (eu: Eu) => eu.perfil !== 'leitor';
export const podeEditarDocumento = (eu: Eu, d: { criado_por: string | null; responsavel_id: string | null; setor_id: string | null }) =>
  eu.perfil !== 'leitor' && (d.criado_por === eu.id || d.responsavel_id === eu.id || podeCriarNoSetor(eu, d.setor_id));
