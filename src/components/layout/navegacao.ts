import type { ModuloId } from '@/domain/modulos';
import {
  Home, LayoutGrid, LayoutDashboard, Target, Gauge, ClipboardList, FolderKanban, ListChecks, Settings, Sparkles, FileText, ShieldAlert,
  Network, Briefcase, Landmark, UsersRound, type LucideIcon,
} from 'lucide-react';

export type GrupoNav = 'Estratégia' | 'Execução' | 'Qualidade' | 'Pessoas';
export const GRUPOS: GrupoNav[] = ['Estratégia', 'Execução', 'Qualidade', 'Pessoas'];

export interface ItemNav {
  rota: string; rotulo: string; icone: LucideIcon; descricao: string; grupo?: GrupoNav;
  soAdmin?: boolean; noCelular?: boolean; consultoria?: boolean; financas?: boolean; rh?: boolean; modulo?: ModuloId;
}

export const NAVEGACAO: ItemNav[] = [
  { rota: '/', rotulo: 'Início', icone: LayoutGrid, noCelular: true, descricao: 'Todos os módulos' },
  { rota: '/meu-espaco', rotulo: 'Meu espaço', icone: Home, noCelular: true, descricao: 'Suas tarefas, notas, carreira e RH' },
  { rota: '/painel', rotulo: 'Painel', icone: LayoutDashboard, noCelular: true, modulo: 'painel', grupo: 'Estratégia', descricao: 'A empresa num olhar' },
  { rota: '/estrategia', rotulo: 'Estratégia', icone: Target, modulo: 'estrategia', grupo: 'Estratégia', descricao: 'Identidade, mapa e objetivos' },
  { rota: '/kpis', rotulo: 'KPIs', icone: Gauge, noCelular: true, modulo: 'kpis', grupo: 'Estratégia', descricao: 'Indicadores, metas e faróis' },
  { rota: '/planos', rotulo: 'Planos de Ação', icone: ClipboardList, modulo: 'planos', grupo: 'Execução', descricao: 'Iniciativas e ações por objetivo' },
  { rota: '/projetos', rotulo: 'Projetos', icone: FolderKanban, modulo: 'projetos', grupo: 'Execução', descricao: 'Cronograma, tarefas e custos' },
  { rota: '/acoes', rotulo: 'Todas as Ações', icone: ListChecks, modulo: 'acoes', grupo: 'Execução', descricao: 'Tudo o que está em andamento' },
  { rota: '/kaizen', rotulo: 'Estúdio Kaizen', icone: Sparkles, modulo: 'kaizen', grupo: 'Execução', descricao: 'Ferramentas da qualidade e melhoria' },
  { rota: '/documentos', rotulo: 'Documentos', icone: FileText, modulo: 'documentos', grupo: 'Qualidade', descricao: 'Procedimentos, versões e aprovações' },
  { rota: '/nao-conformidades', rotulo: 'Não Conformidades', icone: ShieldAlert, modulo: 'nao_conformidades', grupo: 'Qualidade', descricao: 'Registro, causa e tratativa' },
  { rota: '/rh', rotulo: 'Gestão de Pessoas', icone: UsersRound, rh: true, modulo: 'rh', grupo: 'Pessoas', descricao: 'Cadastro, salários e feedbacks' },
  { rota: '/organograma', rotulo: 'Organograma', icone: Network, modulo: 'organograma', grupo: 'Pessoas', descricao: 'Setores e quem faz parte' },
  { rota: '/financas', rotulo: 'Finanças', icone: Landmark, financas: true, modulo: 'financas', descricao: 'DRE, fluxo de caixa e orçamento' },
  { rota: '/consultoria', rotulo: 'Consultoria', icone: Briefcase, consultoria: true, modulo: 'consultoria', descricao: 'Diagnósticos e acompanhamento' },
  { rota: '/configuracoes', rotulo: 'Configurações', icone: Settings, soAdmin: true, descricao: 'Usuários, setores e acessos' },
];
