import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { store } from '@/store';

interface Resultado { tipo: string; titulo: string; rota: string }

/** Busca global (Ctrl+K): objetivos, KPIs, planos, projetos e ações. */
export function BuscaGlobal() {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState('');
  const [indice, setIndice] = useState<Resultado[]>([]);
  const navegar = useNavigate();

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setAberto((a) => !a); }
      if (e.key === 'Escape') setAberto(false);
    };
    const abrir = () => setAberto(true);
    window.addEventListener('keydown', tecla);
    window.addEventListener('abrir-busca', abrir);
    return () => { window.removeEventListener('keydown', tecla); window.removeEventListener('abrir-busca', abrir); };
  }, []);

  useEffect(() => {
    if (!aberto) return;
    setTermo('');
    Promise.all([store.listar('objetivos'), store.listar('kpis'), store.listar('iniciativas'), store.listar('acoes')])
      .then(([objs, kpis, inis, acoes]) => setIndice([
        ...objs.map((o) => ({ tipo: 'Objetivo', titulo: o.titulo, rota: `/estrategia?objetivo=${o.id}` })),
        ...kpis.map((k) => ({ tipo: 'KPI', titulo: k.nome, rota: `/kpis/${k.id}` })),
        ...inis.map((i) => ({
          tipo: i.tipo === 'plano' ? 'Plano' : 'Projeto', titulo: `${i.codigo} · ${i.nome}`,
          rota: `/${i.tipo === 'plano' ? 'planos' : 'projetos'}/${i.id}`,
        })),
        ...acoes.map((a) => {
          const ini = inis.find((i) => i.id === a.iniciativa_id);
          return { tipo: 'Ação', titulo: a.o_que, rota: `/${ini?.tipo === 'plano' ? 'planos' : 'projetos'}/${a.iniciativa_id}` };
        }),
      ]));
  }, [aberto]);

  const resultados = useMemo(() => {
    const t = termo.trim().toLowerCase();
    return t ? indice.filter((r) => r.titulo.toLowerCase().includes(t)).slice(0, 12) : [];
  }, [termo, indice]);

  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[12vh]" onClick={() => setAberto(false)}>
      <div className="w-full max-w-xl overflow-hidden rounded-card bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-borda px-4">
          <Search size={18} className="text-texto-sec" />
          <input autoFocus value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar objetivos, KPIs, planos, projetos e ações…"
            className="w-full py-3.5 text-sm outline-none"
            onKeyDown={(e) => { if (e.key === 'Enter' && resultados[0]) { navegar(resultados[0].rota); setAberto(false); } }} />
        </div>
        <ul className="max-h-80 overflow-y-auto">
          {resultados.map((r, i) => (
            <li key={i}>
              <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-lavanda"
                onClick={() => { navegar(r.rota); setAberto(false); }}>
                <span className="w-16 shrink-0 text-xs text-texto-sec">{r.tipo}</span> {r.titulo}
              </button>
            </li>
          ))}
          {termo && !resultados.length && <li className="px-4 py-6 text-center text-sm text-texto-sec">Nada encontrado.</li>}
        </ul>
      </div>
    </div>
  );
}
