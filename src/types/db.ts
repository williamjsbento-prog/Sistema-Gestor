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
  /** Empresa de consultoria (S.I.): liga o módulo Consultoria. Só muda pelo banco. */
  consultoria?: boolean;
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
  /** Termo de abertura (0015). */
  escopo?: string | null; fora_escopo?: string | null; smart?: Smart | null; investimento_previsto?: number | null;
}
/** Objetivo SMART: cada letra é um texto curto; `kpi_id` opcional no Mensurável. */
export interface Smart { especifico?: string; mensuravel?: string; atingivel?: string; relevante?: string; temporal?: string; kpi_id?: string | null }
export type StatusEntrega = 'prevista' | 'entregue' | 'aprovada';
export interface ProjetoEntrega {
  id: UUID; empresa_id: UUID; iniciativa_id: UUID; nome: string; data_prevista: ISODate | null; data_entrega: ISODate | null;
  responsavel_id: UUID | null; status: StatusEntrega; evidencia: string | null; ordem: number;
}
export interface ProjetoItem { id: UUID; empresa_id: UUID; iniciativa_id: UUID; tipo: 'premissa' | 'restricao'; texto: string; quebrada: boolean; ordem: number }
export type NivelRisco3 = 'baixa' | 'media' | 'alta';
export type ImpactoRisco = 'baixo' | 'medio' | 'alto';
export interface ProjetoRisco {
  id: UUID; empresa_id: UUID; iniciativa_id: UUID; descricao: string; probabilidade: NivelRisco3; impacto: ImpactoRisco;
  resposta: 'evitar' | 'mitigar' | 'transferir' | 'aceitar'; acao: string | null; responsavel_id: UUID | null; status: 'aberto' | 'fechado';
}
export interface ProjetoCusto { id: UUID; empresa_id: UUID; iniciativa_id: UUID; data: ISODate; categoria: string; descricao: string; valor: number }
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
export type TipoDocumento = 'procedimento' | 'instrucao' | 'politica' | 'manual' | 'formulario' | 'registro' | 'externo' | 'licenca' | 'outro';
export type StatusDocumento = 'rascunho' | 'vigente' | 'obsoleto';
export type StatusVersao = 'rascunho' | 'em_aprovacao' | 'reprovada' | 'aprovada' | 'obsoleta';
export interface Documento {
  id: UUID; empresa_id: UUID; codigo: string; titulo: string; tipo: TipoDocumento; setor_id: UUID | null;
  responsavel_id: UUID | null; status: StatusDocumento; versao_vigente_id: UUID | null; periodicidade_meses: number;
  proxima_revisao: ISODate | null; criado_por: UUID | null; criado_em: string; atualizado_em: string; exemplo?: boolean;
  /** Leitura obrigatória para o público (setores; vazio = toda a empresa). */
  leitura_obrigatoria?: boolean; publico_setores?: UUID[]; palavras_chave?: string | null;
  /** Validade de documento externo ou licença (alvará, AVCB, certificado). */
  validade?: ISODate | null;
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
// ---------- Consultoria (S.I.) ----------
export type StatusClienteConsultoria = 'prospect' | 'ativo' | 'pausado' | 'encerrado';
export type VinculoStatus = 'sem' | 'aguardando' | 'ativo' | 'revogado';
export interface ConsultoriaCliente {
  id: UUID; empresa_id: UUID; nome: string; cnpj: string | null; segmento: string | null; colaboradores: number | null;
  contato_nome: string | null; contato_email: string | null; contato_telefone: string | null;
  consultor_id: UUID | null; apoio_id: UUID | null; status: StatusClienteConsultoria; inicio: ISODate | null; criado_em: string;
  vinculo_status: VinculoStatus; vinculo_codigo: string | null; vinculo_expira: string | null; cliente_empresa_id: UUID | null;
  vinculo_aprovado_em: string | null; vinculo_aprovado_por: string | null; vinculo_revogado_em: string | null;
  consultora_nome: string | null; consultor_nome: string | null; apoio_nome: string | null;
}
export interface ConsultoriaDiagnostico {
  id: UUID; empresa_id: UUID; cliente_id: UUID; tipo: 'inicial' | 'acompanhamento' | 'final'; data: ISODate;
  status: 'em_andamento' | 'concluido'; pesos: Record<string, number>;
  dor_principal: string | null; sucesso_6m: string | null; ja_tentaram: string | null; dispostos_mudar: string | null;
  swot?: Partial<Record<'forcas' | 'fraquezas' | 'oportunidades' | 'ameacas', string>>;
  /** Canvas da Dor (mesmo formato do Kaizen); {} enquanto vazio. */
  canvas_dor?: Record<string, unknown>;
  criado_por: UUID | null; criado_em: string;
}
export type GrupoFinanceiro = 'receita_bruta' | 'deducoes' | 'custos' | 'pessoal' | 'administrativas' | 'comerciais'
  | 'receitas_financeiras' | 'despesas_financeiras' | 'outras_receitas' | 'impostos_lucro'
  | 'investimentos' | 'emprestimos' | 'retiradas' | 'transferencias';
/** cliente_id nulo = finanças da própria empresa; preenchido = cliente da carteira da S.I. */
export interface FinanceiroCategoria { id: UUID; empresa_id: UUID; cliente_id: UUID | null; nome: string; grupo: GrupoFinanceiro; criado_em: string }
export interface FinanceiroImportacao {
  id: UUID; empresa_id: UUID; cliente_id: UUID | null; arquivo: string; total: number; inseridos: number; atualizados: number; rejeitados: number;
  erros: { linha: number; motivo: string }[]; criado_por: UUID | null; criado_em: string;
}
export interface FinanceiroLancamento {
  id: UUID; empresa_id: UUID; cliente_id: UUID | null; tipo: 'receita' | 'despesa'; descricao: string; valor: number;
  competencia: ISODate | null; vencimento: ISODate | null; pagamento: ISODate | null; status: 'aberto' | 'pago' | 'cancelado';
  categoria_id: UUID | null; categoria_origem: string | null; pessoa: string | null; documento: string | null; chave: string;
  importacao_id: UUID | null; criado_em: string; atualizado_em: string;
}
export interface FinanceiroDepara { id: UUID; empresa_id: UUID; cliente_id: UUID | null; origem: string; categoria_id: UUID }
// ---- RH (0022)
export interface RhConfig { id: UUID; empresa_id: UUID; usuarios_rh: UUID[] }
export interface RhCargo { id: UUID; empresa_id: UUID; nome: string; setor_id: UUID | null; descricao: string | null; faixa_min: number | null; faixa_max: number | null; criado_em: string }
export type Escolaridade = 'fundamental_incompleto' | 'fundamental' | 'medio_incompleto' | 'medio' | 'tecnico' | 'superior_incompleto' | 'superior' | 'pos' | 'mestrado' | 'doutorado';
export interface FormacaoRh { tipo: 'graduacao' | 'pos' | 'tecnico' | 'curso' | 'certificacao' | 'idioma'; curso: string; instituicao?: string; conclusao?: string }
export interface RhColaborador {
  id: UUID; empresa_id: UUID; nome: string; email: string | null; telefone: string | null; nascimento: ISODate | null; admissao: ISODate | null;
  desligamento: ISODate | null; motivo_desligamento: 'pedido' | 'dispensa_sem_justa' | 'dispensa_justa' | 'fim_contrato' | 'acordo' | 'aposentadoria' | 'outro' | null;
  tipo_contrato: 'clt' | 'pj' | 'estagio' | 'temporario' | 'autonomo' | 'socio' | 'outro'; situacao: 'ativo' | 'ferias' | 'afastado' | 'desligado';
  cargo_id: UUID | null; setor_id: UUID | null; gestor_id: UUID | null; usuario_id: UUID | null; escolaridade: Escolaridade | null;
  formacoes: FormacaoRh[]; observacoes: string | null; criado_em: string; atualizado_em: string;
}
export interface RhSalario { id: UUID; empresa_id: UUID; colaborador_id: UUID; vigencia: ISODate; valor: number; motivo: 'admissao' | 'promocao' | 'merito' | 'dissidio' | 'ajuste' | 'enquadramento' | 'outro'; observacao: string | null; criado_por: UUID | null; criado_em: string }
export interface RhFeedback { id: UUID; empresa_id: UUID; colaborador_id: UUID; data: ISODate; tipo: 'reconhecimento' | 'construtivo' | 'alinhamento' | 'advertencia'; texto: string; combinados: string | null; visivel_colaborador: boolean; autor_id: UUID | null; criado_em: string }
export interface RhLembrete { id: UUID; empresa_id: UUID; colaborador_id: UUID | null; data: ISODate; titulo: string; tipo: 'ferias' | 'exame' | 'documento' | 'experiencia' | 'reuniao' | 'treinamento' | 'outro'; concluido: boolean; criado_por: UUID | null; criado_em: string }
export interface ModuloRestrito {
  id: UUID; empresa_id: UUID;
  modulo: 'painel' | 'estrategia' | 'kpis' | 'planos' | 'projetos' | 'documentos' | 'nao_conformidades' | 'kaizen' | 'acoes' | 'organograma' | 'financas' | 'consultoria' | 'rh';
  usuarios: UUID[]; atualizado_em: string;
}
export interface FinanceiroOrcamento {
  id: UUID; empresa_id: UUID; cliente_id: UUID | null; ano: number; nome: string; status: 'rascunho' | 'aprovado';
  limite_pct: number; observacao: string | null; aprovado_em: string | null; criado_por: UUID | null; criado_em: string;
}
/** valores[0..11] = Jan..Dez, positivos (entrada nas receitas, saída nas despesas). */
export interface FinanceiroOrcamentoValor { id: UUID; empresa_id: UUID; cliente_id: UUID | null; orcamento_id: UUID; categoria_id: UUID; valores: number[]; atualizado_em: string }
export interface FinanceiroModelo { id: UUID; empresa_id: UUID; cliente_id: UUID | null; assinatura: string; mapa: Record<string, unknown>; criado_em: string }
export interface ConsultoriaResposta { id: UUID; empresa_id: UUID; diagnostico_id: UUID; pergunta: string; nota: number; evidencia: string | null }
export interface ConsultoriaAchado {
  id: UUID; empresa_id: UUID; cliente_id: UUID; diagnostico_id: UUID | null; area: string | null; titulo: string;
  situacao: string | null; evidencia: string | null; impacto: string | null; recomendacao: string | null;
  prioridade: 'alta' | 'media' | 'baixa'; status: 'aberto' | 'em_plano' | 'resolvido';
  cliente_iniciativa_id: UUID | null; cliente_plano_codigo: string | null; criado_em: string;
}
export interface ConsultoriaExpectativa {
  id: UUID; empresa_id: UUID; cliente_id: UUID; pergunta: string; resposta: string | null; como_medir: string | null;
  resultado: string | null; situacao: 'pendente' | 'atingida' | 'parcial' | 'nao_atingida';
  cliente_kpi_id: UUID | null; cliente_kpi_nome: string | null; ordem: number;
}
export interface ConsultoriaNota { id: UUID; empresa_id: UUID; cliente_id: UUID; texto: string; autor_id: UUID | null; criado_em: string }

export interface Tabelas {
  empresas: Empresa; usuarios: Usuario; convites: Convite; setores: Setor; auditoria: Auditoria;
  identidade: Identidade; valores: Valor; perspectivas: Perspectiva; objetivos: Objetivo;
  relacoes_objetivos: RelacaoObjetivo; kpis: Kpi; kpi_lancamentos: KpiLancamento;
  kpi_analises: KpiAnalise; iniciativas: Iniciativa; iniciativa_kpis: IniciativaKpi; iniciativa_objetivos: IniciativaObjetivo; ferramentas: Ferramenta; kaizen_pastas: KaizenPasta; nao_conformidades: NaoConformidade;
  documentos: Documento; documento_versoes: DocumentoVersao; documento_aprovacoes: DocumentoAprovacao; documento_leituras: DocumentoLeitura;
  matriz: Matriz; acoes: Acao; acao_dependencias: AcaoDependencia;
  projeto_entregas: ProjetoEntrega; projeto_itens: ProjetoItem; projeto_riscos: ProjetoRisco; projeto_custos: ProjetoCusto;
  fin_categorias: FinCategoria; fin_lancamentos: FinLancamento; fin_metas: FinMeta; notas: Nota;
  carreira: Carreira; carreira_marcos: CarreiraMarco; carreira_competencias: CarreiraCompetencia;
  carreira_metas: CarreiraMeta;
  consultoria_clientes: ConsultoriaCliente; consultoria_diagnosticos: ConsultoriaDiagnostico; consultoria_respostas: ConsultoriaResposta;
  consultoria_achados: ConsultoriaAchado; consultoria_expectativas: ConsultoriaExpectativa; consultoria_notas: ConsultoriaNota;
  financeiro_categorias: FinanceiroCategoria; financeiro_importacoes: FinanceiroImportacao; financeiro_lancamentos: FinanceiroLancamento;
  financeiro_depara: FinanceiroDepara; financeiro_modelos: FinanceiroModelo;
  modulos_restritos: ModuloRestrito;
  rh_config: RhConfig; rh_cargos: RhCargo; rh_colaboradores: RhColaborador; rh_salarios: RhSalario; rh_feedbacks: RhFeedback; rh_lembretes: RhLembrete; financeiro_orcamentos: FinanceiroOrcamento; financeiro_orcamento_valores: FinanceiroOrcamentoValor;
}
export type Tabela = keyof Tabelas;
