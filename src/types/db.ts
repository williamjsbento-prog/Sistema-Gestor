// Tipos espelhando supabase/migrations/0001_schema.sql
export type UUID = string;
export type ISODate = string; // 'aaaa-mm-dd'

export type Plano = 'essencial' | 'profissional';
export type Perfil = 'admin' | 'gestor' | 'membro' | 'leitor';
export type Referencia = 'Maior Melhor' | 'Menor Melhor';
export type KpiTipo = 'Processo' | 'Resultado' | 'Estrutura';
export type Unidade = '%' | 'número' | 'R$' | 'dias';
export type Situacao = 'Dentro do Esperado' | 'Fora do Esperado';
export type IniciativaTipo = 'plano' | 'projeto' | 'rotina';
export type Prioridade = 'Baixa' | 'Média' | 'Alta';
export type StatusManual = null | 'rascunho' | 'cancelado';
export type NivelAB = 'Alto' | 'Baixo';
export type AcaoStatus = 'Não Iniciado' | 'Em Andamento' | 'Concluído' | 'Cancelado';
export type FinTipo = 'receita' | 'despesa';

export interface Empresa {
  id: UUID; nome: string; codigo: string; logo_url: string | null; plano: Plano;
  pesos_matriz: PesosMatriz; exemplo?: boolean; criado_em: string;
}
export interface Usuario {
  id: UUID; empresa_id: UUID; nome: string; email: string; login: string; cargo: string | null;
  foto_url: string | null; perfil: Perfil; setor_id: UUID | null; ativo: boolean;
  assistente_concluido: boolean; exemplo?: boolean;
  /** Só no app (não é coluna): o setor do usuário e as subclassificações abaixo dele. */
  setores_geridos?: UUID[];
}
export interface Convite {
  id: UUID; empresa_id: UUID; email: string; nome: string; perfil: Perfil;
  setor_id: UUID | null; expira_em: string; aceito_em: string | null; criado_em?: string;
}
/** Setor ou subclassificação (pai_id aponta para o setor de cima; até 4 níveis). */
export interface Setor { id: UUID; empresa_id: UUID; nome: string; cor: string; pai_id: UUID | null; exemplo?: boolean }

export interface Identidade { empresa_id: UUID; missao: string | null; visao: string | null; proposito: string | null }
/** Trilha de auditoria (só leitura, só Administrador). */
export interface Auditoria {
  id: number; empresa_id: UUID; usuario_id: UUID | null; tabela: string;
  operacao: 'INSERT' | 'UPDATE' | 'DELETE'; registro_id: string | null;
  antes: Record<string, unknown> | null; depois: Record<string, unknown> | null; em: string;
}
export interface Valor { id: UUID; empresa_id: UUID; nome: string; descricao: string | null; ordem: number }
export interface Perspectiva { id: UUID; empresa_id: UUID; nome: string; ordem: number; cor: string }
export interface Objetivo {
  id: UUID; empresa_id: UUID; perspectiva_id: UUID; titulo: string; descricao: string | null;
  responsavel_id: UUID | null; ordem: number; exemplo?: boolean;
}
export interface RelacaoObjetivo { id: UUID; empresa_id: UUID; origem_id: UUID; destino_id: UUID }

export interface Kpi {
  id: UUID; empresa_id: UUID; setor_id: UUID | null; nome: string; objetivo: string | null;
  formula: string | null; referencia: Referencia; tipo: KpiTipo; unidade: Unidade;
  periodicidade: string; definicao_meta: string | null; fonte: string | null; coleta: string | null;
  observacao: string | null; responsavel_id: UUID | null; objetivo_id: UUID | null;
  tolerancia_amarelo: number; exemplo?: boolean;
}
export interface KpiLancamento {
  id: UUID; empresa_id: UUID; kpi_id: UUID; ano: number; mes: number;
  numerador: number | null; denominador: number | null; resultado_direto: number | null; meta: number | null;
}
export interface KpiAnalise {
  id: UUID; empresa_id: UUID; kpi_id: UUID; ano: number; mes: number; situacao: Situacao | null;
  analise: string | null; acao: string | null; responsavel_id: UUID | null; prazo: ISODate | null;
  status: AcaoStatus; iniciativa_id: UUID | null;
}

export interface Iniciativa {
  id: UUID; empresa_id: UUID; tipo: IniciativaTipo; codigo: string; nome: string;
  objetivo_problema: string | null; responsavel_id: UUID | null; apoio_id: UUID | null;
  setor_id: UUID | null; prioridade: Prioridade; report_gestao: boolean; observacoes: string | null;
  status_manual: StatusManual; atualizado_em: string; exemplo?: boolean;
  /** Datas planejadas (projetos). Sem elas, valem as datas das ações. */
  inicio: ISODate | null; fim: ISODate | null; resultado_esperado: string | null; arquivado: boolean;
}
/** Estúdio Kaizen: Ishikawa, 5 Porquês e mapeamento de processos (conteúdo em `dados`). */
export interface KaizenPasta {
  id: UUID; empresa_id: UUID; nome: string; descricao: string | null; cor: string; setor_id: UUID | null;
  criado_por: UUID | null; criado_em: string; exemplo?: boolean;
}
export interface Ferramenta {
  id: UUID; empresa_id: UUID; tipo: 'ishikawa' | 'cinco_porques' | 'processo' | 'canvas_dor' | 'quadro' | 'reuniao'; titulo: string; descricao: string | null;
  /** Pasta do Estúdio Kaizen e sessão compartilhada (0014). */
  pasta_id: UUID | null; sessao_aberta: boolean;
  dados: Record<string, unknown>; setor_id: UUID | null; responsavel_id: UUID | null; kpi_id: UUID | null;
  iniciativa_id: UUID | null; criado_por: UUID | null; criado_em: string; atualizado_em: string; exemplo?: boolean;
}
// ---------- Não Conformidades ----------
export type OrigemNc = 'processo' | 'produto' | 'cliente' | 'fornecedor' | 'auditoria' | 'seguranca' | 'ambiental' | 'outro';
export type GravidadeNc = 'baixa' | 'media' | 'alta';
export type StatusNc = 'aberta' | 'em_tratamento' | 'verificacao' | 'encerrada' | 'cancelada';
export interface NaoConformidade {
  id: UUID; empresa_id: UUID; ano: number; numero: number; descricao: string; data_ocorrencia: ISODate;
  local: string | null; setor_id: UUID | null; origem: OrigemNc; gravidade: GravidadeNc; acao_imediata: string | null;
  foto_caminho: string | null; foto_nome: string | null; custo: number | null; status: StatusNc;
  responsavel_id: UUID | null; prazo: ISODate | null; causa: string | null; ferramenta_id: UUID | null;
  iniciativa_id: UUID | null; eficaz: boolean | null; verificacao: string | null; motivo_cancelamento: string | null;
  registrado_por: UUID | null; encerrada_por: UUID | null; encerrada_em: string | null;
  criado_em: string; atualizado_em: string; exemplo?: boolean;
}
// ---------- Gestão de Documentos ----------
export type TipoDocumento = 'procedimento' | 'instrucao' | 'politica' | 'manual' | 'formulario' | 'registro' | 'outro';
export type StatusDocumento = 'rascunho' | 'vigente' | 'obsoleto';
export type StatusVersao = 'rascunho' | 'em_aprovacao' | 'reprovada' | 'aprovada' | 'obsoleta';
export interface Documento {
  id: UUID; empresa_id: UUID; codigo: string; titulo: string; tipo: TipoDocumento; setor_id: UUID | null;
  responsavel_id: UUID | null; status: StatusDocumento; versao_vigente_id: UUID | null; periodicidade_meses: number;
  proxima_revisao: ISODate | null; criado_por: UUID | null; criado_em: string; atualizado_em: string; exemplo?: boolean;
}
export interface DocumentoVersao {
  id: UUID; empresa_id: UUID; documento_id: UUID; numero: number; status: StatusVersao; rodada: number; conteudo: string;
  resumo_alteracao: string | null; arquivo_caminho: string | null; arquivo_nome: string | null; criado_por: UUID | null;
  criado_em: string; atualizado_em: string; enviado_em: string | null; publicado_em: string | null;
}
export interface DocumentoAprovacao {
  id: UUID; empresa_id: UUID; versao_id: UUID; rodada: number; etapa: 'revisao' | 'aprovacao'; aprovador_id: UUID;
  decisao: 'pendente' | 'aprovado' | 'reprovado' | 'cancelado'; comentario: string | null; decidido_em: string | null;
}
export interface DocumentoLeitura { id: UUID; empresa_id: UUID; versao_id: UUID; usuario_id: UUID; lido_em: string }

/** Projeto/plano ↔ objetivo do mapa estratégico (N:N). */
export interface IniciativaObjetivo { empresa_id: UUID; iniciativa_id: UUID; objetivo_id: UUID }
export interface IniciativaKpi { empresa_id: UUID; iniciativa_id: UUID; kpi_id: UUID }

export type NotasMatriz = {
  estrategia: number; cliente: number; financeiro: number; risco: number;
  custo: number; prazo: number; pessoas: number; complexidade: number;
};
export type PesosMatriz = NotasMatriz;
export interface Matriz {
  iniciativa_id: UUID; empresa_id: UUID; impacto: NivelAB | null; esforco: NivelAB | null;
  notas: NotasMatriz | null; pesos: PesosMatriz | null; quadrante: string | null;
}

export interface Acao {
  id: UUID; empresa_id: UUID; iniciativa_id: UUID; o_que: string; por_que: string | null;
  onde: string | null; como: string | null; quanto: number | null;
  responsavel_id: UUID | null; apoio_id: UUID | null; inicio: ISODate | null; fim: ISODate | null;
  conclusao: ISODate | null; pct_conclusao: number; status: AcaoStatus; observacao: string | null; ordem: number;
  /** Cronograma: tarefa-mãe, duração em dias úteis e marco (0013). */
  pai_id: UUID | null; duracao_dias: number | null; marco: boolean;
}
export interface AcaoDependencia {
  id: UUID; empresa_id: UUID; acao_id: UUID; antecessora_id: UUID; tipo: 'TI' | 'II' | 'TT' | 'IT'; defasagem_dias: number;
}

// ---------- Meu espaço ----------
export interface FinCategoria { id: UUID; usuario_id: UUID; nome: string; tipo: FinTipo; cor: string; icone: string }
export interface FinLancamento {
  id: UUID; usuario_id: UUID; tipo: FinTipo; descricao: string; valor: number; data: ISODate;
  categoria_id: UUID | null; pago: boolean; recorrente_mensal: boolean; origem_id: UUID | null;
}
export interface FinMeta {
  id: UUID; usuario_id: UUID; nome: string; valor_alvo: number; valor_guardado: number;
  prazo: ISODate | null; cor: string;
}
export interface ChecklistItem { texto: string; feito: boolean }
export interface Nota {
  id: UUID; usuario_id: UUID; titulo: string; texto: string; cor: string; fixada: boolean;
  checklist: ChecklistItem[]; etiqueta: string | null; iniciativa_id: UUID | null; atualizado_em: string;
}
export interface Carreira {
  usuario_id: UUID; cargo_atual: string | null; area_atual: string | null;
  cargo_desejado: string | null; prazo_desejado: ISODate | null; motivacao: string | null;
}
export interface CarreiraMarco { id: UUID; usuario_id: UUID; titulo: string; data_prevista: ISODate | null; concluido: boolean; ordem: number }
export interface CarreiraCompetencia { id: UUID; usuario_id: UUID; nome: string; nivel_atual: number; nivel_desejado: number }
export interface CarreiraMeta {
  id: UUID; usuario_id: UUID; titulo: string; tipo: 'curso' | 'certificação' | 'leitura' | 'experiência' | 'outro';
  prazo: ISODate | null; status: 'A fazer' | 'Fazendo' | 'Feito'; link: string | null;
}

/** Mapa nome-da-tabela → tipo da linha. Usado pela camada `store`. */
export interface Tabelas {
  empresas: Empresa; usuarios: Usuario; convites: Convite; setores: Setor; auditoria: Auditoria;
  identidade: Identidade; valores: Valor; perspectivas: Perspectiva; objetivos: Objetivo;
  relacoes_objetivos: RelacaoObjetivo; kpis: Kpi; kpi_lancamentos: KpiLancamento;
  kpi_analises: KpiAnalise; iniciativas: Iniciativa; iniciativa_kpis: IniciativaKpi; iniciativa_objetivos: IniciativaObjetivo; ferramentas: Ferramenta; kaizen_pastas: KaizenPasta; nao_conformidades: NaoConformidade;
  documentos: Documento; documento_versoes: DocumentoVersao; documento_aprovacoes: DocumentoAprovacao; documento_leituras: DocumentoLeitura;
  matriz: Matriz; acoes: Acao; acao_dependencias: AcaoDependencia;
  fin_categorias: FinCategoria; fin_lancamentos: FinLancamento; fin_metas: FinMeta; notas: Nota;
  carreira: Carreira; carreira_marcos: CarreiraMarco; carreira_competencias: CarreiraCompetencia;
  carreira_metas: CarreiraMeta;
}
export type Tabela = keyof Tabelas;
