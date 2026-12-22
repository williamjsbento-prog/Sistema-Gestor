import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { HelpCircle, Lock, MoreHorizontal, X, ChevronDown } from 'lucide-react';
import type { Farol } from '@/domain/calc';
import { iniciais } from '@/lib/format';
import { urlImagemSegura } from '@/lib/seguranca';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

// ---------- Botões ----------
type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo';
export function Botao({ variante = 'primario', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  const v = {
    primario: 'bg-primary text-white hover:bg-primary-dark',
    secundario: 'bg-white border border-borda text-texto hover:bg-fundo',
    fantasma: 'text-texto-sec hover:bg-lavanda hover:text-primary',
    perigo: 'bg-farol-vermelho text-white hover:opacity-90',
  }[variante];
  return <button {...p} className={cx('inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:opacity-50', v, className)} />;
}

// ---------- Cartão ----------
export const Cartao = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cx('rounded-card border border-borda bg-white p-4', className)}>{children}</div>
);

// ---------- Cabeçalho de página: título à esquerda, UM botão principal à direita, "⋯" opcional ----------
export function CabecalhoPagina({ titulo, subtitulo, acao, menu }: {
  titulo: ReactNode; subtitulo?: ReactNode; acao?: ReactNode; menu?: { rotulo: string; onClick: () => void }[];
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-texto">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-texto-sec">{subtitulo}</p>}
      </div>
      <div className="flex items-center gap-2">
        {menu && menu.length > 0 && <MenuMais itens={menu} />}
        {acao}
      </div>
    </div>
  );
}

export function MenuMais({ itens }: { itens: { rotulo: string; onClick: () => void }[] }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fechar = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener('mousedown', fechar);
    return () => document.removeEventListener('mousedown', fechar);
  }, []);
  return (
    <div ref={ref} className="relative">
      <Botao variante="secundario" aria-label="Mais opções" onClick={() => setAberto(!aberto)}><MoreHorizontal size={16} /></Botao>
      {aberto && (
        <div className="absolute right-0 z-30 mt-1 w-56 rounded-lg border border-borda bg-white py-1 shadow-lg">
          {itens.map((i) => (
            <button key={i.rotulo} className="block w-full px-3 py-2 text-left text-sm hover:bg-lavanda"
              onClick={() => { setAberto(false); i.onClick(); }}>{i.rotulo}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Tela vazia que ensina ----------
export function TelaVazia({ icone, titulo, texto, acao }: { icone: ReactNode; titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-borda bg-white px-6 py-14 text-center">
      <div className="mb-3 rounded-full bg-lavanda p-4 text-primary">{icone}</div>
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <p className="mt-1 max-w-md text-sm text-texto-sec">{texto}</p>
      {acao && <div className="mt-5">{acao}</div>}
    </div>
  );
}

// ---------- "?" com explicação de uma frase ----------
export function Ajuda({ texto }: { texto: string }) {
  return (
    <span className="group relative inline-flex align-middle">
      <HelpCircle size={14} className="cursor-help text-texto-sec" />
      <span className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-1 w-56 -translate-x-1/2 rounded-md bg-marinho px-2.5 py-1.5 text-xs font-normal text-white opacity-0 transition group-hover:opacity-100">{texto}</span>
    </span>
  );
}
export const GLOSSARIO = {
  farol: 'Cor que mostra se o resultado está bom (verde), perto da meta (amarelo) ou longe dela (vermelho).',
  menorMelhor: 'Quanto menor o resultado, melhor. Ex.: retrabalho, prazo de entrega.',
  maiorMelhor: 'Quanto maior o resultado, melhor. Ex.: vendas, NPS.',
  quadrante: 'Posição do projeto na matriz Impacto × Esforço, que indica a prioridade.',
  tolerancia: 'Quanto o resultado pode se afastar da meta e ainda ficar amarelo, em % da meta.',
  reportGestao: 'Marque para o item aparecer no filtro de reporte à diretoria.',
};

// ---------- Recurso travado ----------
export function Cadeado({ children, travado, inline }: { children?: ReactNode; travado: boolean; inline?: boolean }) {
  if (!travado) return <>{children}</>;
  if (inline) return <span className="inline-flex items-center gap-1 text-xs text-roxo"><Lock size={12} /> Disponível no Profissional</span>;
  return (
    <div className="flex items-center gap-2 rounded-card border border-dashed border-roxo/40 bg-roxo/5 px-4 py-3 text-sm text-roxo">
      <Lock size={16} /> Disponível no Profissional
    </div>
  );
}

// ---------- Farol e selos ----------
const COR_FAROL: Record<Farol, string> = { verde: '#12B886', amarelo: '#F59F00', vermelho: '#E03131', cinza: '#ADB5BD' };
export const FarolBolinha = ({ farol, tamanho = 10 }: { farol: Farol; tamanho?: number }) => (
  <span title={`Farol ${farol}`} className="inline-block shrink-0 rounded-full" style={{ width: tamanho, height: tamanho, background: COR_FAROL[farol] }} />
);

const COR_SELO: Record<string, string> = {
  'Finalizado': 'bg-farol-verde/15 text-[#087F5B]', 'Em Dia': 'bg-farol-verde/15 text-[#087F5B]',
  'Dentro Previsto': 'bg-farol-verde/15 text-[#087F5B]', 'Concluído': 'bg-farol-verde/15 text-[#087F5B]',
  'Atrasado': 'bg-farol-vermelho/15 text-farol-vermelho', 'Fora Previsto': 'bg-farol-vermelho/15 text-farol-vermelho',
  'Em Andamento': 'bg-farol-amarelo/15 text-[#B07000]', 'Em Aberto': 'bg-farol-amarelo/15 text-[#B07000]',
  'Em andamento': 'bg-primary/10 text-primary', 'No prazo': 'bg-primary/10 text-primary',
  'Atenção': 'bg-farol-amarelo/15 text-[#B07000]', 'Alta': 'bg-farol-vermelho/10 text-farol-vermelho',
  'Rápido Ganho': 'bg-farol-verde/15 text-[#087F5B]', 'Alta Prioridade': 'bg-primary/10 text-primary',
  'On Hold': 'bg-farol-vermelho/10 text-farol-vermelho',
};
export const Selo = ({ texto }: { texto: string }) => (
  <span className={cx('inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', COR_SELO[texto] ?? 'bg-gray-100 text-texto-sec')}>{texto}</span>
);

export const BarraProgresso = ({ pct, cor = '#3B5BDB' }: { pct: number; cor?: string }) => (
  <div className="flex items-center gap-2">
    <div className="h-2 w-full min-w-16 overflow-hidden rounded-full bg-gray-100">
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: cor }} />
    </div>
    <span className="w-10 text-right text-xs text-texto-sec">{pct}%</span>
  </div>
);

export function Avatar({ nome, foto, tamanho = 32 }: { nome: string; foto?: string | null; tamanho?: number }) {
  const src = urlImagemSegura(foto);
  return src
    ? <img src={src} referrerPolicy="no-referrer" alt={nome} className="rounded-full object-cover" style={{ width: tamanho, height: tamanho }} />
    : <span className="inline-flex items-center justify-center rounded-full bg-roxo text-xs font-semibold text-white" style={{ width: tamanho, height: tamanho }}>{iniciais(nome)}</span>;
}

// ---------- Abas ----------
export function Abas<T extends string>({ abas, ativa, onChange }: { abas: { id: T; rotulo: ReactNode }[]; ativa: T; onChange: (id: T) => void }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-borda">
      {abas.map((a) => (
        <button key={a.id} onClick={() => onChange(a.id)}
          className={cx('whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium',
            a.id === ativa ? 'border-primary text-primary' : 'border-transparent text-texto-sec hover:text-texto')}>
          {a.rotulo}
        </button>
      ))}
    </div>
  );
}

// ---------- Modal (tela cheia no celular) ----------
export function Modal({ titulo, aberto, onFechar, children, largura = 'max-w-lg' }: {
  titulo: string; aberto: boolean; onFechar: () => void; children: ReactNode; largura?: string;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onFechar();
    if (aberto) document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [aberto, onFechar]);
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onFechar}>
      <div className={cx('max-h-full w-full overflow-y-auto bg-white p-5 sm:rounded-card', largura, 'h-full sm:h-auto')} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button onClick={onFechar} aria-label="Fechar" className="text-texto-sec hover:text-texto"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- "Mais detalhes" recolhido ----------
export function MaisDetalhes({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setAberto(!aberto)} className="flex items-center gap-1 text-sm font-medium text-primary">
        <ChevronDown size={16} className={cx('transition', aberto && 'rotate-180')} /> Mais detalhes
      </button>
      {aberto && <div className="mt-3 space-y-3">{children}</div>}
    </div>
  );
}
