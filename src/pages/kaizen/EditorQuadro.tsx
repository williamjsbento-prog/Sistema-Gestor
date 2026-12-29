import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Circle, Copy, Diamond, Frame, Hand, Maximize, Minus, MousePointer2, Plus, Redo2, Square, StickyNote, Trash2, Type, Undo2,
} from 'lucide-react';
import { cx } from '@/components/ui';
import {
  apagarItens, duplicarItens, itensNaArea, limitesQuadro, novoId, novoItemQuadro, quadroVazio,
  type ConectorQuadro, type DadosQuadro, type ItemQuadro, type TipoItemQuadro,
} from '@/domain/ferramentas';
import type { Colaboracao, PropsEditor } from './DetalheFerramenta';

type Ferramenta = 'selecionar' | 'mao' | 'seta' | TipoItemQuadro;
type Arrasto =
  | { tipo: 'mover'; x0: number; y0: number; origem: Map<string, { x: number; y: number }>; moveu: boolean }
  | { tipo: 'redimensionar'; id: string; x0: number; y0: number; w0: number; h0: number }
  | { tipo: 'pan'; x0: number; y0: number; px: number; py: number }
  | { tipo: 'area'; x0: number; y0: number; x: number; y: number }
  | null;

const CORES = ['#FFF3BF', '#FFE8CC', '#FFE3E3', '#E5DBFF', '#D0EBFF', '#D3F9D8', '#FFFFFF', '#1E1B4B'];
const FERRAMENTAS: { id: Ferramenta; rotulo: string; tecla: string; Icone: typeof Square }[] = [
  { id: 'selecionar', rotulo: 'Selecionar', tecla: 'V', Icone: MousePointer2 },
  { id: 'mao', rotulo: 'Mover a tela', tecla: 'H', Icone: Hand },
  { id: 'nota', rotulo: 'Nota adesiva', tecla: 'N', Icone: StickyNote },
  { id: 'texto', rotulo: 'Texto', tecla: 'T', Icone: Type },
  { id: 'retangulo', rotulo: 'Retângulo', tecla: 'R', Icone: Square },
  { id: 'elipse', rotulo: 'Elipse', tecla: 'O', Icone: Circle },
  { id: 'losango', rotulo: 'Losango', tecla: 'L', Icone: Diamond },
  { id: 'moldura', rotulo: 'Moldura (agrupar área)', tecla: 'F', Icone: Frame },
  { id: 'seta', rotulo: 'Seta: clique em um item e depois em outro', tecla: 'S', Icone: ArrowUpRight },
];
const escuro = (cor: string) => cor === '#1E1B4B';

/** Ponto onde a linha entre os centros sai da borda do item. */
function borda(i: ItemQuadro, para: { x: number; y: number }) {
  const cx0 = i.x + i.w / 2, cy0 = i.y + i.h / 2; const dx = para.x - cx0, dy = para.y - cy0;
  if (!dx && !dy) return { x: cx0, y: cy0 };
  const t = Math.min(Math.abs((i.w / 2) / (dx || 1e-9)), Math.abs((i.h / 2) / (dy || 1e-9)));
  return { x: cx0 + dx * t, y: cy0 + dy * t };
}

/** Quadro livre (estilo Miro): notas, formas, textos, molduras e setas num espaço infinito. */
export function EditorQuadro({ inicial, salvar, somenteLeitura, colab }: PropsEditor<DadosQuadro> & { colab: Colaboracao }) {
  const [d, setD] = useState<DadosQuadro>(() => ({ ...quadroVazio(), ...inicial }));
  const [sel, setSel] = useState<string[]>([]);
  const [ferr, setFerr] = useState<Ferramenta>('selecionar');
  const [editando, setEditando] = useState<string | null>(null);
  const [origemSeta, setOrigemSeta] = useState<string | null>(null);
  const [vista, setVista] = useState({ x: 40, y: 40, z: 1 });
  const [arrasto, setArrasto] = useState<Arrasto>(null);
  const [espaco, setEspaco] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const historico = useRef<{ passado: DadosQuadro[]; futuro: DadosQuadro[] }>({ passado: [], futuro: [] });
  const atual = useRef(d); atual.current = d;

  const confirmar = useCallback((novo: DadosQuadro, anterior = atual.current) => {
    historico.current.passado = [...historico.current.passado.slice(-49), anterior]; historico.current.futuro = [];
    setD(novo); salvar(novo);
  }, [salvar]);
  const desfazer = () => { const h = historico.current; const a = h.passado.pop(); if (!a) return; h.futuro.push(atual.current); setD(a); salvar(a); setSel([]); };
  const refazer = () => { const h = historico.current; const a = h.futuro.pop(); if (!a) return; h.passado.push(atual.current); setD(a); salvar(a); setSel([]); };

  const mundo = (e: { clientX: number; clientY: number }) => {
    const r = area.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - vista.x) / vista.z, y: (e.clientY - r.top - vista.y) / vista.z };
  };
  const zoomEm = (fator: number, cxTela?: number, cyTela?: number) => setVista((v) => {
    const r = area.current?.getBoundingClientRect(); const px = cxTela ?? (r ? r.width / 2 : 0), py = cyTela ?? (r ? r.height / 2 : 0);
    const z = Math.min(3, Math.max(0.15, v.z * fator));
    return { z, x: px - ((px - v.x) / v.z) * z, y: py - ((py - v.y) / v.z) * z };
  });
  const ajustar = useCallback(() => {
    const r = area.current?.getBoundingClientRect(); if (!r) return;
    const l = limitesQuadro(atual.current.itens);
    const z = Math.min(1.5, Math.max(0.15, Math.min((r.width - 80) / l.w, (r.height - 80) / l.h)));
    setVista({ z, x: (r.width - l.w * z) / 2 - l.x * z, y: (r.height - l.h * z) / 2 - l.y * z });
  }, []);
  useEffect(() => { if (atual.current.itens.length) ajustar(); }, [ajustar]);

  // Teclado
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (alvo.tagName === 'TEXTAREA' || alvo.tagName === 'INPUT' || alvo.tagName === 'SELECT') return;
      if (e.code === 'Space') { setEspaco(e.type === 'keydown'); e.preventDefault(); return; }
      if (e.type !== 'keydown') return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) refazer(); else desfazer(); return; }
      if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); refazer(); return; }
      if (somenteLeitura) return;
      if (ctrl && e.key.toLowerCase() === 'd' && sel.length) { e.preventDefault(); const r = duplicarItens(atual.current, sel); confirmar(r.dados); setSel(r.novos); return; }
      if (ctrl && e.key.toLowerCase() === 'a') { e.preventDefault(); setSel(atual.current.itens.map((i) => i.id)); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) { e.preventDefault(); confirmar(apagarItens(atual.current, sel)); setSel([]); return; }
      if (e.key === 'Escape') { setSel([]); setOrigemSeta(null); setFerr('selecionar'); return; }
      if (ctrl || e.altKey) return;
      const f = FERRAMENTAS.find((x) => x.tecla.toLowerCase() === e.key.toLowerCase());
      if (f) setFerr(f.id);
    };
    window.addEventListener('keydown', tecla); window.addEventListener('keyup', tecla);
    return () => { window.removeEventListener('keydown', tecla); window.removeEventListener('keyup', tecla); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- ponteiro no fundo ----------
  function noFundo(e: React.PointerEvent) {
    if (e.button === 1 || e.button === 2 || ferr === 'mao' || espaco) {
      e.preventDefault(); setArrasto({ tipo: 'pan', x0: e.clientX, y0: e.clientY, px: vista.x, py: vista.y }); return;
    }
    setEditando(null);
    const p = mundo(e);
    if (!somenteLeitura && ferr !== 'selecionar' && ferr !== 'seta') {
      const t = ferr as TipoItemQuadro; const base = novoItemQuadro(t, 0, 0);
      const item = { ...base, x: Math.round(p.x - base.w / 2), y: Math.round(p.y - base.h / 2) };
      const dados = t === 'moldura' ? { ...d, itens: [item, ...d.itens] } : { ...d, itens: [...d.itens, item] };
      confirmar(dados); setSel([item.id]); setFerr('selecionar');
      // Abre a edição depois que o clique termina; antes disso o navegador tiraria o foco do campo.
      if (t !== 'moldura') window.setTimeout(() => setEditando(item.id), 0);
      return;
    }
    setOrigemSeta(null);
    if (!e.shiftKey) setSel([]);
    setArrasto({ tipo: 'area', x0: p.x, y0: p.y, x: p.x, y: p.y });
  }

  // ---------- ponteiro num item ----------
  function noItem(e: React.PointerEvent, i: ItemQuadro) {
    if (e.button !== 0 || ferr === 'mao' || espaco) return;
    e.stopPropagation();
    if (ferr === 'seta' && !somenteLeitura) {
      if (!origemSeta) { setOrigemSeta(i.id); return; }
      if (origemSeta !== i.id && !d.conectores.some((c) => c.de === origemSeta && c.para === i.id)) {
        confirmar({ ...d, conectores: [...d.conectores, { id: novoId(), de: origemSeta, para: i.id }] });
      }
      setOrigemSeta(null); return;
    }
    const nova = e.shiftKey ? (sel.includes(i.id) ? sel.filter((x) => x !== i.id) : [...sel, i.id]) : sel.includes(i.id) ? sel : [i.id];
    setSel(nova);
    if (somenteLeitura || editando === i.id) return;
    // Moldura leva junto o que está dentro dela.
    const ids = new Set(nova);
    for (const m of d.itens.filter((x) => x.tipo === 'moldura' && ids.has(x.id))) itensNaArea(d.itens, m).forEach((x) => ids.add(x));
    const p = mundo(e);
    setArrasto({ tipo: 'mover', x0: p.x, y0: p.y, moveu: false, origem: new Map(d.itens.filter((x) => ids.has(x.id)).map((x) => [x.id, { x: x.x, y: x.y }])) });
  }

  function aoMover(e: React.PointerEvent) {
    const p = mundo(e);
    colab.enviarCursor(Math.round(p.x), Math.round(p.y));
    if (!arrasto) return;
    if (arrasto.tipo === 'pan') { setVista((v) => ({ ...v, x: arrasto.px + e.clientX - arrasto.x0, y: arrasto.py + e.clientY - arrasto.y0 })); return; }
    if (arrasto.tipo === 'area') { setArrasto({ ...arrasto, x: p.x, y: p.y }); return; }
    if (arrasto.tipo === 'mover') {
      const dx = Math.round(p.x - arrasto.x0), dy = Math.round(p.y - arrasto.y0);
      if (!arrasto.moveu && Math.abs(dx) + Math.abs(dy) < 3) return;
      if (!arrasto.moveu) setArrasto({ ...arrasto, moveu: true });
      setD((v) => ({ ...v, itens: v.itens.map((i) => { const o = arrasto.origem.get(i.id); return o ? { ...i, x: o.x + dx, y: o.y + dy } : i; }) }));
      return;
    }
    if (arrasto.tipo === 'redimensionar') {
      const w = Math.max(40, Math.round(arrasto.w0 + p.x - arrasto.x0)), h = Math.max(30, Math.round(arrasto.h0 + p.y - arrasto.y0));
      setD((v) => ({ ...v, itens: v.itens.map((i) => (i.id === arrasto.id ? { ...i, w, h } : i)) }));
    }
  }
  function aoSoltar() {
    if (!arrasto) return;
    if (arrasto.tipo === 'area') {
      const ids = itensNaArea(d.itens, { x: arrasto.x0, y: arrasto.y0, w: arrasto.x - arrasto.x0, h: arrasto.y - arrasto.y0 });
      if (ids.length) setSel((s) => [...new Set([...s, ...ids])]);
    }
    if ((arrasto.tipo === 'mover' && arrasto.moveu) || arrasto.tipo === 'redimensionar') {
      const antes = { ...d, itens: d.itens.map((i) => {
        if (arrasto.tipo === 'mover') { const o = arrasto.origem.get(i.id); return o ? { ...i, ...o } : i; }
        return i.id === arrasto.id ? { ...i, w: arrasto.w0, h: arrasto.h0 } : i;
      }) };
      confirmar(d, antes);
    }
    setArrasto(null);
  }

  const mudarItens = (ids: string[], patch: Partial<ItemQuadro>) => confirmar({ ...d, itens: d.itens.map((i) => (ids.includes(i.id) ? { ...i, ...patch } : i)) });
  const selecionados = d.itens.filter((i) => sel.includes(i.id));
  const setaSel = d.conectores.find((c) => sel.includes(c.id));
  const porId = new Map(d.itens.map((i) => [i.id, i]));
  const cursorTela = ferr === 'mao' || espaco ? (arrasto?.tipo === 'pan' ? 'grabbing' : 'grab') : ferr === 'selecionar' ? 'default' : 'crosshair';

  return (
    <div className="relative overflow-hidden rounded-card border border-borda bg-[#FAFBFC]" style={{ height: 'calc(100vh - 260px)', minHeight: 480 }}>
      {/* Barra de ferramentas */}
      {!somenteLeitura && (
        <div className="absolute left-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-0.5 rounded-xl border border-borda bg-white p-1 shadow-md">
          {FERRAMENTAS.map(({ id, rotulo, tecla, Icone }) => (
            <button key={id} title={`${rotulo} (${tecla})`} aria-label={rotulo} onClick={() => { setFerr(id); setOrigemSeta(null); }}
              className={cx('rounded-lg p-2', ferr === id ? 'bg-primary text-white' : 'text-texto-sec hover:bg-lavanda hover:text-primary')}><Icone size={18} /></button>
          ))}
        </div>
      )}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-0.5 rounded-xl border border-borda bg-white p-1 text-sm shadow-md">
        <BotaoBarra titulo="Desfazer (Ctrl+Z)" onClick={desfazer}><Undo2 size={16} /></BotaoBarra>
        <BotaoBarra titulo="Refazer (Ctrl+Y)" onClick={refazer}><Redo2 size={16} /></BotaoBarra>
        <span className="mx-1 h-5 w-px bg-borda" />
        <BotaoBarra titulo="Diminuir zoom" onClick={() => zoomEm(1 / 1.2)}><Minus size={16} /></BotaoBarra>
        <span className="w-11 text-center tabular-nums text-texto-sec">{Math.round(vista.z * 100)}%</span>
        <BotaoBarra titulo="Aumentar zoom" onClick={() => zoomEm(1.2)}><Plus size={16} /></BotaoBarra>
        <BotaoBarra titulo="Ver tudo" onClick={ajustar}><Maximize size={16} /></BotaoBarra>
      </div>
      {!somenteLeitura && (selecionados.length > 0 || setaSel) && (
        <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-borda bg-white p-1.5 shadow-md">
          {selecionados.length > 0 && CORES.map((c) => (
            <button key={c} aria-label={`Cor ${c}`} onClick={() => mudarItens(sel, { cor: c })} className="h-6 w-6 rounded-full border border-black/10" style={{ background: c }} />
          ))}
          {setaSel && (
            <input placeholder="Texto da seta" value={setaSel.texto ?? ''} aria-label="Texto da seta" className="w-36 rounded border border-borda px-2 py-0.5 text-sm"
              onChange={(e) => setD((v) => ({ ...v, conectores: v.conectores.map((c) => (c.id === setaSel.id ? { ...c, texto: e.target.value } : c)) }))}
              onBlur={() => confirmar(atual.current)} />
          )}
          <span className="mx-1 h-5 w-px bg-borda" />
          {selecionados.length > 0 && <BotaoBarra titulo="Duplicar (Ctrl+D)" onClick={() => { const r = duplicarItens(d, sel); confirmar(r.dados); setSel(r.novos); }}><Copy size={16} /></BotaoBarra>}
          <BotaoBarra titulo="Apagar (Delete)" onClick={() => { confirmar(apagarItens(d, sel)); setSel([]); }}><Trash2 size={16} /></BotaoBarra>
        </div>
      )}
      {ferr === 'seta' && <p className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-marinho px-3 py-1 text-xs text-white">{origemSeta ? 'Agora clique no item de destino' : 'Clique no item de origem da seta'}</p>}
      {!d.itens.length && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <p className="max-w-sm text-center text-sm text-texto-sec">{somenteLeitura ? 'Quadro vazio.' : <>Escolha uma ferramenta à esquerda e clique no quadro. Atalhos: <b>N</b> nota, <b>T</b> texto, <b>S</b> seta. Arraste com o botão do meio (ou segure espaço) para mover a tela; Ctrl + rodinha dá zoom.</>}</p>
        </div>
      )}

      <div ref={area} className="absolute inset-0 touch-none select-none" style={{ cursor: cursorTela,
        backgroundImage: 'radial-gradient(#DEE2E6 1px, transparent 1px)', backgroundSize: `${24 * vista.z}px ${24 * vista.z}px`, backgroundPosition: `${vista.x}px ${vista.y}px` }}
        onPointerDown={noFundo} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerLeave={aoSoltar} onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) { const r = area.current!.getBoundingClientRect(); zoomEm(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top); }
          else setVista((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
        }}>
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
          {/* Molduras ficam atrás */}
          {d.itens.filter((i) => i.tipo === 'moldura').map((i) => (
            <Item key={i.id} i={i} sel={sel.includes(i.id)} editando={editando === i.id} somenteLeitura={somenteLeitura} origemSeta={origemSeta === i.id}
              aoApertar={(e) => noItem(e, i)} aoEditar={() => !somenteLeitura && setEditando(i.id)} aoTexto={(t) => setD((v) => ({ ...v, itens: v.itens.map((x) => (x.id === i.id ? { ...x, texto: t } : x)) }))}
              aoSairTexto={() => { setEditando(null); confirmar(atual.current); }}
              aoRedimensionar={(e) => { e.stopPropagation(); const p = mundo(e); setArrasto({ tipo: 'redimensionar', id: i.id, x0: p.x, y0: p.y, w0: i.w, h0: i.h }); }} />
          ))}
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
            <defs><marker id="quadro-seta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#495057" /></marker></defs>
            {d.conectores.map((c) => <Seta key={c.id} c={c} de={porId.get(c.de)} para={porId.get(c.para)} sel={sel.includes(c.id)}
              aoClicar={() => !somenteLeitura && setSel([c.id])} />)}
            {arrasto?.tipo === 'area' && (
              <rect x={Math.min(arrasto.x0, arrasto.x)} y={Math.min(arrasto.y0, arrasto.y)} width={Math.abs(arrasto.x - arrasto.x0)} height={Math.abs(arrasto.y - arrasto.y0)}
                fill="#3B5BDB" fillOpacity={0.08} stroke="#3B5BDB" strokeDasharray="4 3" strokeWidth={1 / vista.z} />
            )}
          </svg>
          {d.itens.filter((i) => i.tipo !== 'moldura').map((i) => (
            <Item key={i.id} i={i} sel={sel.includes(i.id)} editando={editando === i.id} somenteLeitura={somenteLeitura} origemSeta={origemSeta === i.id}
              aoApertar={(e) => noItem(e, i)} aoEditar={() => !somenteLeitura && setEditando(i.id)} aoTexto={(t) => setD((v) => ({ ...v, itens: v.itens.map((x) => (x.id === i.id ? { ...x, texto: t } : x)) }))}
              aoSairTexto={() => { setEditando(null); confirmar(atual.current); }}
              aoRedimensionar={(e) => { e.stopPropagation(); const p = mundo(e); setArrasto({ tipo: 'redimensionar', id: i.id, x0: p.x, y0: p.y, w0: i.w, h0: i.h }); }} />
          ))}
          {/* Cursores de quem está na sessão */}
          {Object.entries(colab.cursores).map(([id, c]) => (
            <div key={id} className="pointer-events-none absolute left-0 top-0 transition-transform duration-75" style={{ transform: `translate(${c.x}px, ${c.y}px) scale(${1 / vista.z})`, transformOrigin: '0 0' }}>
              <MousePointer2 size={18} fill={c.cor} color="white" />
              <span className="ml-3 rounded px-1.5 py-0.5 text-[11px] font-medium text-white" style={{ background: c.cor }}>{c.nome}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const BotaoBarra = ({ titulo, onClick, children }: { titulo: string; onClick: () => void; children: React.ReactNode }) => (
  <button title={titulo} aria-label={titulo} onClick={onClick} className="rounded-lg p-1.5 text-texto-sec hover:bg-lavanda hover:text-primary">{children}</button>
);

function Seta({ c, de, para, sel, aoClicar }: { c: ConectorQuadro; de?: ItemQuadro; para?: ItemQuadro; sel: boolean; aoClicar: () => void }) {
  if (!de || !para) return null;
  const a = borda(de, { x: para.x + para.w / 2, y: para.y + para.h / 2 }), b = borda(para, { x: de.x + de.w / 2, y: de.y + de.h / 2 });
  return (
    <g className="pointer-events-auto cursor-pointer" onPointerDown={(e) => { e.stopPropagation(); aoClicar(); }}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={sel ? '#3B5BDB' : '#495057'} strokeWidth={sel ? 2.5 : 1.6} markerEnd="url(#quadro-seta)" />
      {c.texto && <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} textAnchor="middle" fontSize={12} fill="#495057" paintOrder="stroke" stroke="#FAFBFC" strokeWidth={4}>{c.texto}</text>}
    </g>
  );
}

function Item({ i, sel, editando, somenteLeitura, origemSeta, aoApertar, aoEditar, aoTexto, aoSairTexto, aoRedimensionar }: {
  i: ItemQuadro; sel: boolean; editando: boolean; somenteLeitura: boolean; origemSeta: boolean;
  aoApertar: (e: React.PointerEvent) => void; aoEditar: () => void; aoTexto: (t: string) => void; aoSairTexto: () => void; aoRedimensionar: (e: React.PointerEvent) => void;
}) {
  const forma = i.tipo === 'elipse' ? 'rounded-[50%]' : i.tipo === 'nota' ? 'rounded-sm shadow-[0_2px_6px_rgba(0,0,0,0.15)]' : i.tipo === 'texto' ? '' : 'rounded-lg';
  const fundo = i.tipo === 'texto' ? 'transparent' : i.cor;
  const corTexto = escuro(i.cor) ? '#FFFFFF' : '#1E1B4B';
  const tamanho = i.tipo === 'texto' ? 18 : i.tipo === 'moldura' ? 14 : 14;
  const contorno = i.tipo === 'retangulo' || i.tipo === 'elipse' ? '1.5px solid rgba(0,0,0,0.25)' : i.tipo === 'moldura' ? '1.5px dashed #ADB5BD' : undefined;
  return (
    <div className={cx('absolute', origemSeta && 'ring-4 ring-roxo/40')} style={{ left: i.x, top: i.y, width: i.w, height: i.h }}
      onPointerDown={aoApertar} onDoubleClick={(e) => { e.stopPropagation(); aoEditar(); }}>
      {i.tipo === 'losango' ? (
        <svg className="absolute inset-0" width={i.w} height={i.h}><polygon points={`${i.w / 2},1 ${i.w - 1},${i.h / 2} ${i.w / 2},${i.h - 1} 1,${i.h / 2}`} fill={i.cor} stroke="rgba(0,0,0,0.25)" strokeWidth={1.5} /></svg>
      ) : <div className={cx('absolute inset-0', forma)} style={{ background: fundo, border: contorno }} />}
      <div className={cx('relative flex h-full w-full p-2', i.tipo === 'moldura' ? 'items-start' : i.tipo === 'nota' ? 'items-start' : 'items-center justify-center text-center', i.tipo === 'losango' && 'px-[22%]')}>
        {editando ? (
          <textarea autoFocus value={i.texto} maxLength={2000} onChange={(e) => aoTexto(e.target.value)} onBlur={aoSairTexto} onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur(); }}
            className={cx('h-full w-full resize-none bg-transparent outline-none', i.tipo !== 'nota' && i.tipo !== 'moldura' && 'text-center')} style={{ color: corTexto, fontSize: tamanho, fontWeight: i.tipo === 'moldura' ? 600 : 400 }} />
        ) : (
          <p className={cx('w-full overflow-hidden whitespace-pre-wrap break-words leading-snug', i.tipo === 'moldura' && 'font-semibold text-texto-sec', !i.texto && 'opacity-40')}
            style={{ color: i.tipo === 'moldura' ? undefined : corTexto, fontSize: tamanho }}>{i.texto || (somenteLeitura ? '' : 'Clique duas vezes para escrever')}</p>
        )}
      </div>
      {sel && <div className="pointer-events-none absolute -inset-1 rounded-md border-2 border-primary" />}
      {sel && !somenteLeitura && (
        <div onPointerDown={aoRedimensionar} aria-label="Redimensionar" className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-primary bg-white" />
      )}
    </div>
  );
}

