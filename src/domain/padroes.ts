/** Valores padrão criados para toda nova empresa / novo usuário (espelho de 0003_funcoes.sql). */
import type { FinTipo } from '@/types/db';

export const PERSPECTIVAS_PADRAO = [
  { nome: 'Financeira', ordem: 1, cor: '#3B5BDB' },
  { nome: 'Clientes', ordem: 2, cor: '#7048E8' },
  { nome: 'Processos Internos', ordem: 3, cor: '#1C7ED6' },
  { nome: 'Aprendizado e Crescimento', ordem: 4, cor: '#5F3DC4' },
];

export const CATEGORIAS_PADRAO: { nome: string; tipo: FinTipo; cor: string; icone: string }[] = [
  { nome: 'Salário', tipo: 'receita', cor: '#12B886', icone: 'wallet' },
  { nome: 'Extra', tipo: 'receita', cor: '#3B5BDB', icone: 'sparkles' },
  { nome: 'Moradia', tipo: 'despesa', cor: '#7048E8', icone: 'home' },
  { nome: 'Alimentação', tipo: 'despesa', cor: '#F59F00', icone: 'utensils' },
  { nome: 'Transporte', tipo: 'despesa', cor: '#1C7ED6', icone: 'car' },
  { nome: 'Saúde', tipo: 'despesa', cor: '#E03131', icone: 'heart-pulse' },
  { nome: 'Educação', tipo: 'despesa', cor: '#0CA678', icone: 'graduation-cap' },
  { nome: 'Lazer', tipo: 'despesa', cor: '#E64980', icone: 'party-popper' },
  { nome: 'Contas', tipo: 'despesa', cor: '#868E96', icone: 'receipt' },
  { nome: 'Outros', tipo: 'despesa', cor: '#ADB5BD', icone: 'circle' },
];

/** Cores suaves dos post-its do Meu espaço. */
export const CORES_NOTA: Record<string, string> = {
  amarelo: '#FFF3BF', azul: '#DBE4FF', roxo: '#E5DBFF', verde: '#D3F9D8', rosa: '#FFDEEB', cinza: '#F1F3F5',
};
