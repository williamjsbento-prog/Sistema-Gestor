import type { Tabela, Tabelas } from '@/types/db';

export type Filtro<T extends Tabela> = Partial<Tabelas[T]>;

/** Dados para criar a empresa (código e login opcionais: o banco gera se faltarem). */
export interface DadosEmpresaNova { empresa: string; nome: string; codigo?: string; login?: string }

/** Quem está numa sala de trabalho compartilhada. */
export interface Presente { id: string; nome: string; cor: string }
export interface Sala { enviar(evento: string, dados: Record<string, unknown>): void; sair(): void }

export interface SessaoAuth {
  userId: string;
  email: string;
  /** Cadastro com confirmação de e-mail: a empresa é criada no primeiro login confirmado. */
  empresaPendente?: DadosEmpresaNova;
}

/**
 * Camada `store`: toda leitura e escrita passa por aqui.
 * Duas implementações com as mesmas funções:
 *  - supabaseStore (produção, RLS no banco)
 *  - localStore (modo demonstração em localStorage, login simulado)
 */
export interface Store {
  modo: 'supabase' | 'local';

  // Autenticação
  sessao(): Promise<SessaoAuth | null>;
  /** Empresa (código) + usuário (login ou e-mail) + senha. Quem não é da empresa não entra. */
  entrar(dados: { empresa: string; usuario: string; senha: string }): Promise<void>;
  /** 'pronto' = já entrou; 'confirmar_email' = precisa clicar no link enviado por e-mail. */
  criarConta(dados: DadosEmpresaNova & { email: string; senha: string }): Promise<'pronto' | 'confirmar_email'>;
  /** Termina um cadastro que esperava a confirmação do e-mail (cria a empresa). */
  concluirCadastro(pendente: DadosEmpresaNova): Promise<void>;
  sair(): Promise<void>;
  esqueciSenha(email: string): Promise<void>;
  trocarSenha(nova: string): Promise<void>;
  aoMudarSessao(cb: (s: SessaoAuth | null) => void): () => void;

  // Dados (o filtro é igualdade campo a campo)
  listar<T extends Tabela>(t: T, filtro?: Filtro<T>): Promise<Tabelas[T][]>;
  inserir<T extends Tabela>(t: T, linha: Partial<Tabelas[T]>): Promise<Tabelas[T]>;
  atualizar<T extends Tabela>(t: T, onde: Filtro<T>, patch: Partial<Tabelas[T]>): Promise<void>;
  remover<T extends Tabela>(t: T, onde: Filtro<T>): Promise<void>;
  rpc<R = unknown>(fn: string, args?: Record<string, unknown>): Promise<R>;
  /** Edge Functions (ex.: 'convidar' envia o e-mail de convite). No modo local não faz nada. */
  funcao(nome: string, corpo: Record<string, unknown>): Promise<void>;
  /** Edge Function que devolve JSON (ex.: 'kaizen-ia'). No modo local, rejeita. */
  chamar<R>(nome: string, corpo: Record<string, unknown>): Promise<R>;

  // Tempo real
  /** Avisa quando outra pessoa grava esta linha (a RLS decide quem recebe). */
  assinarLinha<T extends Tabela>(t: T, id: string, cb: (linha: Tabelas[T]) => void): () => void;
  /** Sala "kaizen:<id>": quem está presente e mensagens rápidas (ex.: cursor). */
  sala(topico: string, eu: Presente, aoMudarPresenca: (p: Presente[]) => void, aoReceber?: (evento: string, dados: Record<string, unknown>, de: string) => void): Sala;

  // Arquivos
  enviarArquivo(caminho: string, arquivo: Blob): Promise<string>; // devolve URL pública
  /** Anexo privado de documento (bucket "documentos"): caminho = empresa/documento/arquivo. */
  enviarAnexo(caminho: string, arquivo: File, bucket?: 'documentos' | 'evidencias'): Promise<void>;
  /** Link temporário para abrir/baixar um anexo (expira em minutos). */
  linkAnexo(caminho: string, bucket?: 'documentos' | 'evidencias'): Promise<string>;
}
