import type { ModuloRestrito, Usuario } from '@/types/db';

export type ModuloId = ModuloRestrito['modulo'];
/** Módulos que o Administrador pode restringir a pessoas escolhidas (Meu espaço e Configurações ficam de fora). */
export const MODULOS: { id: ModuloId; nome: string; rota: string }[] = [
  { id: 'painel', nome: 'Painel', rota: '/painel' },
  { id: 'estrategia', nome: 'Estratégia', rota: '/estrategia' },
  { id: 'kpis', nome: 'KPIs', rota: '/kpis' },
  { id: 'planos', nome: 'Planos de Ação', rota: '/planos' },
  { id: 'projetos', nome: 'Projetos', rota: '/projetos' },
  { id: 'documentos', nome: 'Documentos', rota: '/documentos' },
  { id: 'nao_conformidades', nome: 'Não Conformidades', rota: '/nao-conformidades' },
  { id: 'kaizen', nome: 'Estúdio Kaizen', rota: '/kaizen' },
  { id: 'acoes', nome: 'Todas as Ações', rota: '/acoes' },
  { id: 'organograma', nome: 'Organograma', rota: '/organograma' },
  { id: 'financas', nome: 'Finanças', rota: '/financas' },
  { id: 'rh', nome: 'Gestão de Pessoas', rota: '/rh' },
  { id: 'consultoria', nome: 'Consultoria', rota: '/consultoria' },
];
/** Módulos protegidos também no banco (os demais: menu e tela). */
export const PROTEGIDOS_NO_BANCO: ModuloId[] = ['financas', 'rh'];

/** Mesmo critério de tem_modulo (0021): Administrador sempre; sem restrição, todos; com restrição, só os listados. */
export function temModulo(restricoes: Pick<ModuloRestrito, 'modulo' | 'usuarios'>[], u: Pick<Usuario, 'id' | 'perfil'>, modulo: ModuloId) {
  if (u.perfil === 'admin') return true;
  const r = restricoes.find((x) => x.modulo === modulo);
  return !r || r.usuarios.includes(u.id);
}
/** Módulo da rota atual ('/kpis/123' → 'kpis'). */
export function moduloDaRota(caminho: string): ModuloId | null {
  const base = '/' + (caminho.split('/')[1] ?? '');
  return MODULOS.find((m) => m.rota === base)?.id ?? null;
}
