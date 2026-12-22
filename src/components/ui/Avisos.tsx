import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';

interface Aviso { id: number; texto: string; tipo: 'salvo' | 'erro' | 'desfazer'; desfazer?: () => void }
interface Ctx {
  salvo: () => void;
  /** Confirmação com texto próprio (ex.: "Enviado para aprovação"). */
  feito: (texto: string) => void;
  erro: (texto: string) => void;
  /** Excluir sem confirmação: mostra "Desfazer" por 5 segundos. */
  excluido: (texto: string, desfazer: () => void | Promise<void>) => void;
}
const AvisoCtx = createContext<Ctx>(null!);

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const seq = useRef(0);
  const tirar = (id: number) => setAvisos((a) => a.filter((x) => x.id !== id));
  const mostrar = useCallback((a: Omit<Aviso, 'id'>, ms: number) => {
    const id = ++seq.current;
    setAvisos((l) => [...l.filter((x) => !(a.tipo === 'salvo' && x.tipo === 'salvo')), { ...a, id }]);
    setTimeout(() => tirar(id), ms);
  }, []);

  const ctx: Ctx = {
    salvo: () => mostrar({ texto: 'Salvo', tipo: 'salvo' }, 1500),
    feito: (texto: string) => mostrar({ texto, tipo: 'salvo' }, 2500),
    erro: (texto) => mostrar({ texto, tipo: 'erro' }, 5000),
    excluido: (texto, desfazer) => mostrar({ texto, tipo: 'desfazer', desfazer }, 5000),
  };

  return (
    <AvisoCtx.Provider value={ctx}>
      {children}
      <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 md:bottom-6">
        {avisos.map((a) => (
          <div key={a.id} className={`pointer-events-auto flex items-center gap-3 rounded-lg px-4 py-2 text-sm shadow-lg ${
            a.tipo === 'erro' ? 'bg-farol-vermelho text-white' : a.tipo === 'salvo' ? 'bg-white text-texto-sec border border-borda' : 'bg-marinho text-white'}`}>
            {a.tipo === 'salvo' && <Check size={14} className="text-farol-verde" />}
            {a.texto}
            {a.desfazer && (
              <button className="font-semibold text-[#B6C2FF] hover:underline" onClick={() => { a.desfazer?.(); tirar(a.id); }}>Desfazer</button>
            )}
          </div>
        ))}
      </div>
    </AvisoCtx.Provider>
  );
}
export const useAviso = () => useContext(AvisoCtx);
