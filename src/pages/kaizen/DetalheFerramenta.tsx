import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, CampoLinha, Cartao, Selecao, useAviso } from '@/components/ui';
import { FERRAMENTAS, type DadosCincoPorques, type DadosIshikawa, type DadosProcesso } from '@/domain/ferramentas';
import { podeEditarFerramenta } from '@/domain/permissions';
import { store } from '@/store';
import type { Ferramenta } from '@/types/db';
import { textoErro } from '@/pages/projetos/dados';
import { ICONE_FERRAMENTA } from './EstudioKaizen';
import { EditorIshikawa } from './EditorIshikawa';
import { EditorCincoPorques } from './EditorCincoPorques';
import { EditorProcesso } from './EditorProcesso';

type Estado = 'salvo' | 'pendente' | 'salvando' | 'erro';

/** Salva `dados` com atraso (autosave), e de imediato ao sair da tela. */
function useAutosave(id: string) {
  const [estado, setEstado] = useState<Estado>('salvo');
  const pendente = useRef<unknown>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const gravar = useCallback(async () => {
    clearTimeout(timer.current);
    if (pendente.current === null) return;
    const dados = pendente.current; pendente.current = null;
    setEstado('salvando');
    try { await store.atualizar('ferramentas', { id }, { dados: dados as Record<string, unknown> }); setEstado(pendente.current ? 'pendente' : 'salvo'); }
    catch { setEstado('erro'); pendente.current ??= dados; }
  }, [id]);

  const salvar = useCallback((dados: unknown) => {
    pendente.current = dados; setEstado('pendente');
    clearTimeout(timer.current);
    timer.current = setTimeout(gravar, 800);
  }, [gravar]);

  useEffect(() => {
    const antesDeSair = (e: BeforeUnloadEvent) => { if (pendente.current !== null) { void gravar(); e.preventDefault(); } };
    window.addEventListener('beforeunload', antesDeSair);
    return () => { window.removeEventListener('beforeunload', antesDeSair); void gravar(); };
  }, [gravar]);

  return { estado, salvar };
}

export function DetalheFerramenta() {
  const { id = '' } = useParams();
  const { dados: lista, carregando } = useTabela('ferramentas', { id });
  const f = lista[0];
  if (carregando) return <div className="p-8 text-texto-sec">Carregando…</div>;
  if (!f) return <Cartao><p>Análise não encontrada ou sem acesso.</p><Link to="/kaizen" className="text-primary">Voltar ao Estúdio Kaizen</Link></Cartao>;
  return <Analise key={f.id} f={f} />;
}

function Analise({ f }: { f: Ferramenta }) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro } = useAviso();
  const { dados: kpis } = useTabela('kpis');
  const { estado, salvar } = useAutosave(f.id);
  const podeEditar = podeEditarFerramenta(eu, f);
  const Icone = ICONE_FERRAMENTA[f.tipo];
  const [apagada, setApagada] = useState(false);

  const mudar = (patch: Partial<Ferramenta>) => store.atualizar('ferramentas', { id: f.id }, patch).catch((e) => erro(textoErro(e)));
  async function apagar() {
    if (!confirm(`Apagar a análise "${f.titulo}"? Isso não pode ser desfeito.`)) return;
    try { await store.remover('ferramentas', { id: f.id }); setApagada(true); } catch (e) { erro(textoErro(e)); }
  }
  if (apagada) return <Cartao><p className="mb-2">Análise apagada.</p><Link to="/kaizen" className="text-primary">Voltar ao Estúdio Kaizen</Link></Cartao>;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <Link to="/kaizen" className="mt-1 rounded-lg p-1.5 text-texto-sec hover:bg-lavanda" aria-label="Voltar"><ArrowLeft size={18} /></Link>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-texto-sec"><Icone size={13} />{FERRAMENTAS[f.tipo].nome}</p>
          <div className="text-xl font-semibold">
            {podeEditar ? <CampoLinha valor={f.titulo} salvar={(v) => mudar({ titulo: String(v).trim() || f.titulo })} /> : f.titulo}
          </div>
        </div>
        <SeloSalvamento estado={estado} />
        <Botao variante="secundario" disabled title="Em breve: descreva com suas palavras e o Claude monta a análise para você revisar">
          <Sparkles size={15} className="mr-1 inline" />Elaborar com IA · em breve
        </Botao>
        {podeEditar && <Botao variante="secundario" onClick={apagar} aria-label="Apagar análise"><Trash2 size={15} /></Botao>}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2 text-texto-sec">Setor
          <Selecao className="!w-auto !py-1" disabled={!podeEditar} value={f.setor_id ?? ''} onChange={(e) => mudar({ setor_id: e.target.value || null })}>
            <option value="">Sem setor</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </Selecao>
        </label>
        <label className="flex items-center gap-2 text-texto-sec">KPI afetado
          <Selecao className="!w-auto !py-1" disabled={!podeEditar} value={f.kpi_id ?? ''} onChange={(e) => mudar({ kpi_id: e.target.value || null })}>
            <option value="">—</option>{kpis.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
          </Selecao>
        </label>
        <label className="flex items-center gap-2 text-texto-sec">Responsável
          <Selecao className="!w-auto !py-1" disabled={!podeEditar} value={f.responsavel_id ?? ''} onChange={(e) => mudar({ responsavel_id: e.target.value || null })}>
            <option value="">—</option>{n.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </Selecao>
        </label>
        {f.iniciativa_id && <Link to={`/planos/${f.iniciativa_id}`} className="font-medium text-primary hover:underline">Ver plano de ação gerado →</Link>}
        {!podeEditar && <span className="rounded-full bg-fundo px-2 py-0.5 text-xs text-texto-sec">Somente leitura</span>}
      </div>

      {f.tipo === 'ishikawa' && <EditorIshikawa f={f} inicial={f.dados as unknown as DadosIshikawa} salvar={salvar} somenteLeitura={!podeEditar} />}
      {f.tipo === 'cinco_porques' && <EditorCincoPorques f={f} inicial={f.dados as unknown as DadosCincoPorques} salvar={salvar} somenteLeitura={!podeEditar} />}
      {f.tipo === 'processo' && <EditorProcesso f={f} inicial={f.dados as unknown as DadosProcesso} salvar={salvar} somenteLeitura={!podeEditar} />}
    </>
  );
}

function SeloSalvamento({ estado }: { estado: Estado }) {
  if (estado === 'salvo') return <span className="mt-2 flex items-center gap-1 text-xs text-texto-sec"><Check size={13} />Salvo</span>;
  if (estado === 'erro') return <span className="mt-2 text-xs text-red-600">Não salvou. Tentaremos de novo.</span>;
  return <span className="mt-2 flex items-center gap-1 text-xs text-texto-sec"><Loader2 size={13} className="animate-spin" />Salvando…</span>;
}

export interface PropsEditor<T> { f: Ferramenta; inicial: T; salvar: (d: T) => void; somenteLeitura: boolean }
