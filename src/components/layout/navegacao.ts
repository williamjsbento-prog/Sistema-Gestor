import { Home, LayoutDashboard, Target, Gauge, ClipboardList, FolderKanban, ListChecks, Settings, Sparkles, FileText, ShieldAlert, type LucideIcon } from 'lucide-react';

export interface ItemNav { rota: string; rotulo: string; icone: LucideIcon; soAdmin?: boolean; noCelular?: boolean }

export const NAVEGACAO: ItemNav[] = [
  { rota: '/', rotulo: 'Meu espaço', icone: Home, noCelular: true },
  { rota: '/painel', rotulo: 'Painel', icone: LayoutDashboard, noCelular: true },
  { rota: '/estrategia', rotulo: 'Estratégia', icone: Target },
  { rota: '/kpis', rotulo: 'KPIs', icone: Gauge, noCelular: true },
  { rota: '/planos', rotulo: 'Planos de Ação', icone: ClipboardList },
  { rota: '/projetos', rotulo: 'Projetos', icone: FolderKanban },
  { rota: '/documentos', rotulo: 'Documentos', icone: FileText },
  { rota: '/nao-conformidades', rotulo: 'Não Conformidades', icone: ShieldAlert, noCelular: true },
  { rota: '/kaizen', rotulo: 'Estúdio Kaizen', icone: Sparkles },
  { rota: '/acoes', rotulo: 'Todas as Ações', icone: ListChecks },
  { rota: '/configuracoes', rotulo: 'Configurações', icone: Settings, soAdmin: true },
];
