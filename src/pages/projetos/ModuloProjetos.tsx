import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardList, FolderKanban, Plus } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { Abas, Botao, CabecalhoPagina, TelaVazia } from '@/components/ui';
import { TabelaAcoes } from '@/components/acoes/TabelaAcoes';
import { podeCriarItens } from '@/domain/permissions';
import type { Iniciativa } from '@/types/db';
import { CONFIG_MODULO, ContextoModulo, useProjetos, type TipoModulo } from './dados';
import { CruzamentoKpis } from './CruzamentoKpis';
import { FormProjeto } from './FormProjeto';
import { PainelProjetos } from './PainelProjetos';
import { TabelaProjetos } from './TabelaProjetos';
import { Gantt } from './Gantt';
import { Kanban } from './Kanban';
import { MatrizPortfolio } from './MatrizPortfolio';

type Vista = 'painel' | 'lista' | 'acoes' | 'gantt' | 'kanban' | 'matriz' | 'kpis';
const VISTAS: Record<TipoModulo, { id: Vista; rotulo: string }[]> = {
  projeto: [{ id: 'painel', rotulo: 'Painel' }, { id: 'lista', rotulo: 'Projetos' }, { id: 'acoes', rotulo: 'Ações' },
    { id: 'gantt', rotulo: 'Gantt' }, { id: 'kanban', rotulo: 'Kanban' }, { id: 'matriz', rotulo: 'Matriz' }],
  plano: [{ id: 'painel', rotulo: 'Painel' }, { id: 'lista', rotulo: 'Planos' }, { id: 'acoes', rotulo: 'Tarefas' },
    { id: 'kpis', rotulo: 'KPIs × Planos' }, { id: 'gantt', rotulo: 'Gantt' }, { id: 'kanban', rotulo: 'Kanban' }],
};

/** Projetos ou Planos de Ação: painel, lista, tarefas, Gantt, Kanban e matriz (projetos) ou KPIs × planos. */
export function ModuloProjetos({ tipo = 'projeto' }: { tipo?: TipoModulo }) {
  return <ContextoModulo.Provider value={tipo}><Modulo tipo={tipo} /></ContextoModulo.Provider>;
}

function Modulo({ tipo }: { tipo: TipoModulo }) {
  const cfg = CONFIG_MODULO[tipo];
  const vistas = VISTAS[tipo];
  const { eu } = useEu();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const vista = (vistas.some((v) => v.id === params.get('vista')) ? params.get('vista') : 'painel') as Vista;
  const { linhas, carregando } = useProjetos({ incluirArquivados: true });
  const [form, setForm] = useState<{ aberto: boolean; projeto?: Iniciativa }>({ aberto: false });

  const botao = podeCriarItens(eu) && <Botao onClick={() => setForm({ aberto: true })}><Plus size={16} /> {cfg.novo}</Botao>;
  const formulario = (
    <FormProjeto aberto={form.aberto} projeto={form.projeto} onFechar={() => setForm({ aberto: false })}
      onCriado={(id) => navegar(`${cfg.rota}/${id}`)} />
  );

  if (!carregando && !linhas.length) {
    return (
      <>
        <CabecalhoPagina titulo={cfg.titulo} />
        <TelaVazia icone={tipo === 'plano' ? <ClipboardList size={28} /> : <FolderKanban size={28} />}
          titulo={tipo === 'plano' ? 'Transforme problemas em ações' : 'Organize seus projetos'} texto={cfg.vazio} acao={botao} />
        {formulario}
      </>
    );
  }

  return (
    <>
      <CabecalhoPagina titulo={cfg.titulo} subtitulo={cfg.subtitulo} acao={botao} />
      <Abas abas={vistas} ativa={vista} onChange={(v) => setParams({ vista: v }, { replace: true })} />
      {vista === 'painel' && <PainelProjetos />}
      {vista === 'lista' && <TabelaProjetos onEditar={(p) => setForm({ aberto: true, projeto: p })} />}
      {vista === 'acoes' && <TabelaAcoes escopo={tipo === 'plano' ? 'planos' : 'projetos'} chaveFiltro={`${tipo}s`} />}
      {vista === 'kpis' && <CruzamentoKpis />}
      {vista === 'gantt' && <Gantt />}
      {vista === 'kanban' && <Kanban />}
      {vista === 'matriz' && <MatrizPortfolio />}
      {formulario}
    </>
  );
}
