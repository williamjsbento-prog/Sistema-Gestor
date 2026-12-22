import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Download, Maximize, Minus, Plus, Redo2, Rows3, Trash2, Undo2, Wand2 } from 'lucide-react';
import { Botao, Modal, Texto, cx } from '@/components/ui';
import {
  ALTURA_RAIA, LARGURA_ROTULO_RAIA, ROTULO_NO, TAMANHO_NO, criarLigacao, criarNo, novoId, processoDeEtapas, raiaDoNo,
  rotaLigacao, topoRaias, validarProcesso, type DadosProcesso, type NoProcesso, type TipoNo,
} from '@/domain/ferramentas';
import { exportarSvg, quebrarTexto } from '@/lib/exportarSvg';
import type { PropsEditor } from './DetalheFerramenta';

const GRADE = 10;
const encaixar = (v: number) => Math.round(v / GRADE) * GRADE;
const PALETA: TipoNo[] = ['inicio', 'tarefa', 'decisao', 'subprocesso', 'documento', 'espera', 'fim', 'nota'];
const COR: Record<TipoNo, { borda: string; fundo: string }> = {
  inicio: { borda: '#2F9E44', fundo: '#EBFBEE' }, fim: { borda: '#E03131', fundo: '#FFF5F5' }, espera: { borda: '#E67700', fundo: '#FFF9DB' },
  tarefa: { borda: '#3B5BDB', fundo: '#FFFFFF' }, subprocesso: { borda: '#7048E8', fundo: '#FFFFFF' }, decisao: { borda: '#E67700', fundo: '#FFF9DB' },
  documento: { borda: '#7048E8', fundo: '#F3F0FF' }, nota: { borda: '#868E96', fundo: 'transparent' },
};

type Selecao = { tipo: 'no' | 'ligacao' | 'raia'; id: string } | null;
type Arrasto =
  | { modo: 'pan'; sx: number; sy: number; vx: number; vy: number }
  | { modo: 'no'; id: string; dx: number; dy: number; antes: DadosProcesso; moveu: boolean }
  | { modo: 'ligar'; de: string; x: number; y: number }
  | { modo: 'raia'; indice: number; sy: number; altura0: number; antes: DadosProcesso }
  | null;

/** Um processo vazio ou corrompido nunca derruba o editor. */
function normalizar(d: Partial<DadosProcesso> | undefined): DadosProcesso {
  const raias = Array.isArray(d?.raias) && d.raias.length ? d.raias : [{ id: novoId(), nome: 'Raia 1', altura: ALTURA_RAIA }];
  return { raias, nos: Array.isArray(d?.nos) ? d.nos : [], ligacoes: Array.isArray(d?.ligacoes) ? d.ligacoes : [] };
}

export function EditorProcesso({ f, inicial, salvar, somenteLeitura }: PropsEditor<DadosProcesso>) {
  const [d, setD] = useState<DadosProcesso>(() => normalizar(inicial));
  const [sel, setSel] = useState<Selecao>(null);
  const [vista, setVista] = useState({ x: 20, y: 20, k: 1 });
  const [arrasto, setArrasto] = useState<Arrasto>(null);
  const [cursor, setCursor] = useState<[number, number]>([0, 0]);
  const [etapasAberto, setEtapasAberto] = useState(false);
  const desfazer = useRef<DadosProcesso[]>([]);
  const refazer = useRef<DadosProcesso[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const campoTexto = useRef<HTMLTextAreaElement>(null);
  const [, forcar] = useState(0);

  const tops = useMemo(() => topoRaias(d.raias), [d.raias]);
  const alturaTotal = d.raias.reduce((s, r) => s + r.altura, 0);
  const largura = Math.max(1400, ...d.nos.map((n) => n.x + n.w + 300));
  const avisos = useMemo(() => validarProcesso(d), [d]);
  const noSel = sel?.tipo === 'no' ? d.nos.find((n) => n.id === sel.id) : undefined;
  const ligSel = sel?.tipo === 'ligacao' ? d.ligacoes.find((l) => l.id === sel.id) : undefined;
  const raiaSel = sel?.tipo === 'raia' ? d.raias.findIndex((r) => r.id === sel.id) : -1;

  /** Muda o processo; `antes` entra no histórico de desfazer. */
  const aplicar = useCallback((novo: DadosProcesso, antes: DadosProcesso | null = d) => {
    if (antes) { desfazer.current = [...desfazer.current.slice(-49), antes]; refazer.current = []; }
    setD(novo); salvar(novo);
  }, [d, salvar]);

  const voltar = useCallback((dir: 'desfazer' | 'refazer') => {
    const de = dir === 'desfazer' ? desfazer : refazer, para = dir === 'desfazer' ? refazer : desfazer;
    const alvo = de.current.pop(); if (!alvo) return;
    para.current.push(d); setD(alvo); salvar(alvo); setSel(null); forcar((x) => x + 1);
  }, [d, salvar]);

  const apagarSelecao = useCallback(() => {
    if (!sel || somenteLeitura) return;
    if (sel.tipo === 'no') aplicar({ ...d, nos: d.nos.filter((n) => n.id !== sel.id), ligacoes: d.ligacoes.filter((l) => l.de !== sel.id && l.para !== sel.id) });
    else if (sel.tipo === 'ligacao') aplicar({ ...d, ligacoes: d.ligacoes.filter((l) => l.id !== sel.id) });
    else removerRaia(d.raias.findIndex((r) => r.id === sel.id));
    setSel(null);
  }, [sel, d, aplicar, somenteLeitura]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (alvo.closest('input, textarea, select, [contenteditable]')) return;
      if (!svg.current?.closest('[data-editor-processo]')?.isConnected) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); apagarSelecao(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); voltar(e.shiftKey ? 'refazer' : 'desfazer'); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); voltar('refazer'); }
      else if (e.key === 'Escape') setSel(null);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [sel, apagarSelecao, voltar]);

  useEffect(() => { if (d.nos.length) ajustarTela(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Zoom com a roda do mouse, centrado no ponteiro (listener nativo para poder cancelar a rolagem).
  useEffect(() => {
    const el = svg.current; if (!el) return;
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top;
      setVista((v) => {
        const k = Math.min(2.5, Math.max(0.25, v.k * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
        return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
      });
    };
    el.addEventListener('wheel', roda, { passive: false });
    return () => el.removeEventListener('wheel', roda);
  }, []);

  const ponto = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [(e.clientX - r.left - vista.x) / vista.k, (e.clientY - r.top - vista.y) / vista.k];
  };
  const noEm = (x: number, y: number) => [...d.nos].reverse().find((n) => x >= n.x - 6 && x <= n.x + n.w + 6 && y >= n.y - 6 && y <= n.y + n.h + 6);

  /** Enquadra o desenho inteiro (recebe os dados novos quando acabou de gerá-los). */
  function ajustarTela(dados: DadosProcesso = d) {
    const el = svg.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const w = Math.max(600, ...dados.nos.map((n) => n.x + n.w + 60));
    const h = dados.raias.reduce((s2, x) => s2 + x.altura, 0);
    const k = Math.min(1.2, Math.max(0.25, Math.min((r.width - 40) / w, (r.height - 40) / h)));
    setVista({ k, x: 20, y: 20 });
  }
  const zoom = (fator: number) => {
    const r = svg.current!.getBoundingClientRect(); const px = r.width / 2, py = r.height / 2;
    setVista((v) => { const k = Math.min(2.5, Math.max(0.25, v.k * fator)); return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k }; });
  };

  // ---------- criação ----------
  function adicionar(tipo: TipoNo, x?: number, y?: number) {
    if (somenteLeitura) return;
    const r = svg.current!.getBoundingClientRect();
    const [cx0, cy0] = x === undefined ? ponto({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }) : [x, y!];
    const t = TAMANHO_NO[tipo];
    const nx = encaixar(Math.max(LARGURA_ROTULO_RAIA + 10, cx0 - t.w / 2));
    const ny = encaixar(Math.min(Math.max(0, cy0 - t.h / 2), alturaTotal - t.h));
    const no = criarNo(tipo, nx, ny);
    let ligacoes = d.ligacoes;
    // Atalho de fluxo: com um elemento selecionado, o novo já nasce ligado a ele.
    if (noSel && x === undefined && noSel.tipo !== 'fim' && noSel.tipo !== 'nota' && tipo !== 'nota') {
      no.x = encaixar(noSel.x + noSel.w + 60); no.y = encaixar(noSel.y + noSel.h / 2 - t.h / 2);
      ligacoes = [...ligacoes, criarLigacao(noSel.id, no.id)];
    }
    aplicar({ ...d, nos: [...d.nos, no], ligacoes });
    setSel({ tipo: 'no', id: no.id });
  }

  // ---------- raias ----------
  function adicionarRaia() {
    aplicar({ ...d, raias: [...d.raias, { id: novoId(), nome: `Raia ${d.raias.length + 1}`, altura: ALTURA_RAIA }] });
  }
  function removerRaia(i: number) {
    if (i < 0 || d.raias.length <= 1) return;
    const dentro = d.nos.filter((n) => raiaDoNo(n, d.raias) === i);
    if (dentro.length && !confirm(`Remover a raia "${d.raias[i].nome}" e os ${dentro.length} elemento(s) dentro dela?`)) return;
    const fora = new Set(dentro.map((n) => n.id)); const h = d.raias[i].altura; const base = tops[i] + h;
    aplicar({
      raias: d.raias.filter((_, j) => j !== i),
      nos: d.nos.filter((n) => !fora.has(n.id)).map((n) => (n.y >= base ? { ...n, y: n.y - h } : n)),
      ligacoes: d.ligacoes.filter((l) => !fora.has(l.de) && !fora.has(l.para)),
    });
    setSel(null);
  }
  function moverRaia(i: number, dir: -1 | 1) {
    const j = i + dir; if (j < 0 || j >= d.raias.length) return;
    const [a, b] = dir === 1 ? [i, j] : [j, i]; // a fica acima de b
    const ha = d.raias[a].altura, hb = d.raias[b].altura;
    const nos = d.nos.map((n) => { const r = raiaDoNo(n, d.raias); return r === a ? { ...n, y: n.y + hb } : r === b ? { ...n, y: n.y - ha } : n; });
    const raias = [...d.raias]; [raias[a], raias[b]] = [raias[b], raias[a]];
    aplicar({ ...d, raias, nos });
  }
  const mudarNo = (id: string, patch: Partial<NoProcesso>) => aplicar({ ...d, nos: d.nos.map((n) => (n.id === id ? { ...n, ...patch } : n)) });

  // ---------- ponteiro ----------
  function aoPressionarFundo(e: React.PointerEvent) {
    if (e.button !== 0) return;
    svg.current!.setPointerCapture(e.pointerId);
    setArrasto({ modo: 'pan', sx: e.clientX, sy: e.clientY, vx: vista.x, vy: vista.y });
    setSel(null);
  }
  function aoPressionarNo(e: React.PointerEvent, n: NoProcesso) {
    e.stopPropagation(); if (e.button !== 0) return;
    setSel({ tipo: 'no', id: n.id });
    if (somenteLeitura) return;
    svg.current!.setPointerCapture(e.pointerId);
    const [x, y] = ponto(e);
    setArrasto({ modo: 'no', id: n.id, dx: x - n.x, dy: y - n.y, antes: d, moveu: false });
  }
  function aoPressionarAlca(e: React.PointerEvent, n: NoProcesso) {
    e.stopPropagation(); if (somenteLeitura) return;
    svg.current!.setPointerCapture(e.pointerId);
    const [x, y] = ponto(e);
    setArrasto({ modo: 'ligar', de: n.id, x, y }); setCursor([x, y]);
  }
  function aoPressionarBordaRaia(e: React.PointerEvent, i: number) {
    e.stopPropagation(); if (somenteLeitura) return;
    svg.current!.setPointerCapture(e.pointerId);
    setArrasto({ modo: 'raia', indice: i, sy: e.clientY, altura0: d.raias[i].altura, antes: d });
  }
  function aoMover(e: React.PointerEvent) {
    if (!arrasto) return;
    if (arrasto.modo === 'pan') setVista((v) => ({ ...v, x: arrasto.vx + e.clientX - arrasto.sx, y: arrasto.vy + e.clientY - arrasto.sy }));
    else if (arrasto.modo === 'no') {
      const [x, y] = ponto(e);
      const nx = encaixar(Math.max(LARGURA_ROTULO_RAIA + 4, x - arrasto.dx)), ny = encaixar(Math.max(0, y - arrasto.dy));
      setD((atual) => ({ ...atual, nos: atual.nos.map((n) => (n.id === arrasto.id ? { ...n, x: nx, y: Math.min(ny, alturaTotal - n.h) } : n)) }));
      if (!arrasto.moveu) setArrasto({ ...arrasto, moveu: true });
    } else if (arrasto.modo === 'ligar') setCursor(ponto(e));
    else if (arrasto.modo === 'raia') {
      const i = arrasto.indice; const antes = arrasto.antes;
      const altura = Math.max(80, encaixar(arrasto.altura0 + (e.clientY - arrasto.sy) / vista.k));
      const delta = altura - antes.raias[i].altura; const base = topoRaias(antes.raias)[i] + antes.raias[i].altura;
      setD({ ...antes, raias: antes.raias.map((r, j) => (j === i ? { ...r, altura } : r)), nos: antes.nos.map((n) => (n.y >= base ? { ...n, y: n.y + delta } : n)) });
    }
  }
  function aoSoltar(e: React.PointerEvent) {
    if (!arrasto) return;
    if (arrasto.modo === 'no' && arrasto.moveu) aplicar(d, arrasto.antes);
    else if (arrasto.modo === 'raia') aplicar(d, arrasto.antes);
    else if (arrasto.modo === 'ligar') {
      const [x, y] = ponto(e); const alvo = noEm(x, y);
      if (alvo && alvo.id !== arrasto.de && !d.ligacoes.some((l) => l.de === arrasto.de && l.para === alvo.id)) {
        const origem = d.nos.find((n) => n.id === arrasto.de);
        const jaSaem = d.ligacoes.filter((l) => l.de === arrasto.de).length;
        const rotulo = origem?.tipo === 'decisao' ? (jaSaem === 0 ? 'Sim' : jaSaem === 1 ? 'Não' : undefined) : undefined;
        const lig = criarLigacao(arrasto.de, alvo.id, rotulo);
        aplicar({ ...d, ligacoes: [...d.ligacoes, lig] });
        setSel({ tipo: 'ligacao', id: lig.id });
      }
    }
    setArrasto(null);
  }
  function aoSoltarDaPaleta(e: React.DragEvent) {
    const tipo = e.dataTransfer.getData('application/x-gestor-no') as TipoNo;
    if (!tipo || !(tipo in TAMANHO_NO)) return;
    e.preventDefault();
    const [x, y] = ponto(e); adicionar(tipo, x, y);
  }

  function exportar(formato: 'svg' | 'png') {
    if (!svg.current) return;
    const xs = d.nos.map((n) => n.x + n.w);
    exportarSvg(svg.current, { x: -10, y: -10, w: Math.max(600, ...xs) + 80, h: alturaTotal + 20 }, f.titulo, formato);
  }
  function gerarDeEtapas(texto: string) {
    const novo = processoDeEtapas(texto);
    if (!novo.nos.length) return;
    if (d.nos.length && !confirm('Substituir o desenho atual pelo fluxo gerado? Você pode desfazer depois (Ctrl+Z).')) return;
    aplicar(novo); setEtapasAberto(false); setSel(null);
    setTimeout(() => ajustarTela(novo), 0);
  }

  return (
    <div data-editor-processo className="flex h-[calc(100vh-220px)] min-h-[520px] flex-col overflow-hidden rounded-xl border border-borda bg-white">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center gap-1 border-b border-borda px-2 py-1.5">
        {!somenteLeitura && <>
          <BotaoBarra rotulo="Desfazer (Ctrl+Z)" onClick={() => voltar('desfazer')} desabilitado={!desfazer.current.length}><Undo2 size={16} /></BotaoBarra>
          <BotaoBarra rotulo="Refazer (Ctrl+Y)" onClick={() => voltar('refazer')} desabilitado={!refazer.current.length}><Redo2 size={16} /></BotaoBarra>
          <span className="mx-1 h-5 w-px bg-borda" />
          <BotaoBarra rotulo="Nova raia" onClick={adicionarRaia}><Rows3 size={16} /><span className="ml-1 text-xs">Raia</span></BotaoBarra>
          <BotaoBarra rotulo="Montar o fluxo a partir de uma lista de etapas" onClick={() => setEtapasAberto(true)}><Wand2 size={16} /><span className="ml-1 text-xs">Gerar de etapas</span></BotaoBarra>
          <span className="mx-1 h-5 w-px bg-borda" />
        </>}
        <BotaoBarra rotulo="Diminuir zoom" onClick={() => zoom(1 / 1.2)}><Minus size={16} /></BotaoBarra>
        <span className="w-12 text-center text-xs tabular-nums text-texto-sec">{Math.round(vista.k * 100)}%</span>
        <BotaoBarra rotulo="Aumentar zoom" onClick={() => zoom(1.2)}><Plus size={16} /></BotaoBarra>
        <BotaoBarra rotulo="Ajustar à tela" onClick={() => ajustarTela()}><Maximize size={15} /></BotaoBarra>
        <div className="ml-auto flex items-center gap-1">
          <BotaoBarra rotulo="Baixar imagem PNG" onClick={() => exportar('png')}><Download size={15} /><span className="ml-1 text-xs">PNG</span></BotaoBarra>
          <BotaoBarra rotulo="Baixar SVG (editável em outros programas)" onClick={() => exportar('svg')}><span className="text-xs">SVG</span></BotaoBarra>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Paleta */}
        {!somenteLeitura && (
          <div className="flex w-[92px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-borda bg-fundo p-1.5" aria-label="Elementos">
            {PALETA.map((t) => (
              <button key={t} type="button" draggable onDragStart={(e) => { e.dataTransfer.setData('application/x-gestor-no', t); e.dataTransfer.effectAllowed = 'copy'; }}
                onClick={() => adicionar(t)} title={`${ROTULO_NO[t]}: clique ou arraste para o desenho`}
                className="flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] text-texto-sec hover:bg-white hover:text-marinho hover:shadow-sm">
                <svg width="40" height="28" viewBox="-2 -2 44 32" aria-hidden><FormaNo no={{ id: '', tipo: t, x: 0, y: 0, w: 40, h: 28, texto: '' }} miniatura /></svg>
                {ROTULO_NO[t]}
              </button>
            ))}
          </div>
        )}

        {/* Tela */}
        <div className="relative min-w-0 flex-1" onDragOver={(e) => e.preventDefault()} onDrop={aoSoltarDaPaleta}>
          <svg ref={svg} className={cx('h-full w-full touch-none select-none', arrasto?.modo === 'pan' ? 'cursor-grabbing' : 'cursor-grab')}
            onPointerDown={aoPressionarFundo} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={() => setArrasto(null)}
            fontFamily="Inter, system-ui, sans-serif" role="application" aria-label="Desenho do processo">
            <defs>
              <pattern id="grade-proc" width={GRADE * 2} height={GRADE * 2} patternUnits="userSpaceOnUse"><circle cx={1} cy={1} r={0.8} fill="#DEE2E6" /></pattern>
              <marker id="seta-proc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#495057" /></marker>
              <marker id="seta-proc-sel" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#3B5BDB" /></marker>
              <filter id="sombra-proc" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" floodColor="#1E1B4B" floodOpacity="0.12" /></filter>
            </defs>
            <g data-camada="conteudo" transform={`translate(${vista.x} ${vista.y}) scale(${vista.k})`}>
              <rect data-exportar="nao" x={-4000} y={-4000} width={largura + 8000} height={alturaTotal + 8000} fill="url(#grade-proc)" />
              {/* Raias */}
              {d.raias.map((r, i) => (
                <g key={r.id}>
                  <rect x={0} y={tops[i]} width={largura} height={r.altura} fill={i % 2 ? '#FAFBFF' : '#FFFFFF'} stroke="#CED4DA" />
                  <rect x={0} y={tops[i]} width={LARGURA_ROTULO_RAIA} height={r.altura} fill={raiaSel === i ? '#DBE4FF' : '#EEF0FF'} stroke="#CED4DA"
                    className="cursor-pointer" onPointerDown={(e) => { e.stopPropagation(); setSel({ tipo: 'raia', id: r.id }); }} />
                  <text x={LARGURA_ROTULO_RAIA / 2} y={tops[i] + r.altura / 2} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={600} fill="#1E1B4B"
                    transform={`rotate(-90 ${LARGURA_ROTULO_RAIA / 2} ${tops[i] + r.altura / 2})`} pointerEvents="none">{r.nome.slice(0, Math.floor(r.altura / 8))}</text>
                  {!somenteLeitura && <rect data-exportar="nao" x={0} y={tops[i] + r.altura - 4} width={largura} height={8} fill="transparent" className="cursor-ns-resize"
                    onPointerDown={(e) => aoPressionarBordaRaia(e, i)}><title>Arraste para mudar a altura da raia</title></rect>}
                </g>
              ))}
              {/* Ligações */}
              {d.ligacoes.map((l) => {
                const a = d.nos.find((n) => n.id === l.de), b = d.nos.find((n) => n.id === l.para);
                if (!a || !b) return null;
                const { pontos, meio } = rotaLigacao(a, b);
                const selec = ligSel?.id === l.id; const pts = pontos.map((p) => p.join(',')).join(' ');
                const tracejada = a.tipo === 'nota' || b.tipo === 'nota';
                return (
                  <g key={l.id} onPointerDown={(e) => { e.stopPropagation(); setSel({ tipo: 'ligacao', id: l.id }); }} className="cursor-pointer">
                    <polyline points={pts} fill="none" stroke="transparent" strokeWidth={12} data-exportar="nao" />
                    <polyline points={pts} fill="none" stroke={selec ? '#3B5BDB' : '#495057'} strokeWidth={selec ? 2.2 : 1.5} strokeLinejoin="round"
                      strokeDasharray={tracejada ? '4 3' : undefined} markerEnd={tracejada ? undefined : `url(#${selec ? 'seta-proc-sel' : 'seta-proc'})`} />
                    {l.texto && <>
                      <rect x={meio[0] - l.texto.length * 3.4 - 5} y={meio[1] - 9} width={l.texto.length * 6.8 + 10} height={18} rx={9} fill="#FFFFFF" stroke="#DEE2E6" />
                      <text x={meio[0]} y={meio[1] + 4} textAnchor="middle" fontSize={11} fill="#343A40">{l.texto}</text>
                    </>}
                  </g>
                );
              })}
              {arrasto?.modo === 'ligar' && (() => {
                const a = d.nos.find((n) => n.id === arrasto.de)!;
                return <line data-exportar="nao" x1={a.x + a.w / 2} y1={a.y + a.h / 2} x2={cursor[0]} y2={cursor[1]} stroke="#3B5BDB" strokeWidth={1.5} strokeDasharray="5 4" markerEnd="url(#seta-proc-sel)" />;
              })()}
              {/* Elementos */}
              {d.nos.map((n) => {
                const selec = noSel?.id === n.id;
                return (
                  <g key={n.id} onPointerDown={(e) => aoPressionarNo(e, n)} onDoubleClick={() => campoTexto.current?.focus()}
                    className={somenteLeitura ? 'cursor-pointer' : 'cursor-move'}>
                    <FormaNo no={n} />
                    {selec && <rect data-exportar="nao" x={n.x - 5} y={n.y - 5} width={n.w + 10} height={n.h + 10} rx={8} fill="none" stroke="#3B5BDB" strokeDasharray="4 3" />}
                    {selec && !somenteLeitura && n.tipo !== 'fim' && (
                      <g data-exportar="nao" onPointerDown={(e) => aoPressionarAlca(e, n)} className="cursor-crosshair">
                        <circle cx={n.x + n.w + 16} cy={n.y + n.h / 2} r={8} fill="#3B5BDB" stroke="#fff" strokeWidth={2} />
                        <path d={`M${n.x + n.w + 12},${n.y + n.h / 2} h7 m-3,-3 l3,3 l-3,3`} stroke="#fff" strokeWidth={1.5} fill="none" />
                        <title>Arraste até outro elemento para ligar</title>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
          {!d.nos.length && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="max-w-sm rounded-xl bg-white/90 p-5 text-center text-sm text-texto-sec shadow-sm">
                <p className="mb-1 font-semibold text-marinho">Comece o desenho</p>
                {somenteLeitura ? 'Este processo ainda não tem elementos.' : <>Arraste elementos da paleta, ou use <b>Gerar de etapas</b> para montar o fluxo a partir de uma lista.</>}
              </div>
            </div>
          )}
          <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-texto-sec">
            Arraste o fundo para mover · Roda do mouse = zoom · Bolinha azul liga elementos · Delete apaga · Ctrl+Z desfaz
          </p>
          {avisos.length > 0 && d.nos.length > 0 && (
            <details className="absolute bottom-2 right-3 max-w-xs rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 shadow-sm">
              <summary className="flex cursor-pointer items-center gap-1 px-2 py-1"><AlertTriangle size={13} />{avisos.length} aviso(s) de modelagem</summary>
              <ul className="list-disc space-y-0.5 px-6 pb-2">{avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>
            </details>
          )}
        </div>

        {/* Propriedades */}
        <aside className="w-64 shrink-0 overflow-y-auto border-l border-borda p-3 text-sm" aria-label="Propriedades">
          {noSel ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-texto-sec">{ROTULO_NO[noSel.tipo]}</p>
              <CampoProp rotulo={noSel.tipo === 'nota' ? 'Anotação' : 'Nome'}>
                <textarea ref={campoTexto} key={noSel.id + 't'} rows={2} maxLength={120} disabled={somenteLeitura} defaultValue={noSel.texto}
                  className="w-full rounded-lg border border-borda px-2 py-1" onBlur={(e) => e.target.value !== noSel.texto && mudarNo(noSel.id, { texto: e.target.value })} />
              </CampoProp>
              {(noSel.tipo === 'tarefa' || noSel.tipo === 'subprocesso' || noSel.tipo === 'documento') && <>
                <CampoProp rotulo="Quem executa">
                  <input key={noSel.id + 'r'} maxLength={80} disabled={somenteLeitura} defaultValue={noSel.responsavel ?? ''} className="w-full rounded-lg border border-borda px-2 py-1"
                    onBlur={(e) => e.target.value !== (noSel.responsavel ?? '') && mudarNo(noSel.id, { responsavel: e.target.value })} />
                </CampoProp>
                <CampoProp rotulo="Tempo estimado">
                  <input key={noSel.id + 'm'} maxLength={40} disabled={somenteLeitura} defaultValue={noSel.tempo ?? ''} placeholder="Ex.: 15 min" className="w-full rounded-lg border border-borda px-2 py-1"
                    onBlur={(e) => e.target.value !== (noSel.tempo ?? '') && mudarNo(noSel.id, { tempo: e.target.value })} />
                </CampoProp>
                <CampoProp rotulo="Documentação">
                  <textarea key={noSel.id + 'd'} rows={5} maxLength={2000} disabled={somenteLeitura} defaultValue={noSel.doc ?? ''} placeholder="Como é feito, sistemas usados, regras…"
                    className="w-full rounded-lg border border-borda px-2 py-1" onBlur={(e) => e.target.value !== (noSel.doc ?? '') && mudarNo(noSel.id, { doc: e.target.value })} />
                </CampoProp>
              </>}
              {!somenteLeitura && <Botao variante="secundario" className="w-full" onClick={apagarSelecao}><Trash2 size={14} className="mr-1 inline" />Apagar elemento</Botao>}
            </div>
          ) : ligSel ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-texto-sec">Ligação</p>
              <CampoProp rotulo="Rótulo (ex.: Sim, Não)">
                <input key={ligSel.id} maxLength={30} disabled={somenteLeitura} defaultValue={ligSel.texto ?? ''} className="w-full rounded-lg border border-borda px-2 py-1"
                  onBlur={(e) => e.target.value !== (ligSel.texto ?? '') && aplicar({ ...d, ligacoes: d.ligacoes.map((l) => (l.id === ligSel.id ? { ...l, texto: e.target.value || undefined } : l)) })} />
              </CampoProp>
              {!somenteLeitura && <Botao variante="secundario" className="w-full" onClick={apagarSelecao}><Trash2 size={14} className="mr-1 inline" />Apagar ligação</Botao>}
            </div>
          ) : raiaSel >= 0 ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-texto-sec">Raia</p>
              <CampoProp rotulo="Nome (área ou papel)">
                <input key={d.raias[raiaSel].id} maxLength={40} disabled={somenteLeitura} defaultValue={d.raias[raiaSel].nome} className="w-full rounded-lg border border-borda px-2 py-1"
                  onBlur={(e) => e.target.value.trim() && e.target.value !== d.raias[raiaSel].nome && aplicar({ ...d, raias: d.raias.map((r, j) => (j === raiaSel ? { ...r, nome: e.target.value.trim() } : r)) })} />
              </CampoProp>
              {!somenteLeitura && <>
                <div className="flex gap-2">
                  <Botao variante="secundario" className="flex-1" disabled={raiaSel === 0} onClick={() => moverRaia(raiaSel, -1)}><ArrowUp size={14} className="mr-1 inline" />Subir</Botao>
                  <Botao variante="secundario" className="flex-1" disabled={raiaSel === d.raias.length - 1} onClick={() => moverRaia(raiaSel, 1)}><ArrowDown size={14} className="mr-1 inline" />Descer</Botao>
                </div>
                <Botao variante="secundario" className="w-full" disabled={d.raias.length <= 1} onClick={() => removerRaia(raiaSel)}><Trash2 size={14} className="mr-1 inline" />Remover raia</Botao>
                <p className="text-xs text-texto-sec">Arraste a borda de baixo da raia para mudar a altura.</p>
              </>}
            </div>
          ) : (
            <div className="space-y-2 text-texto-sec">
              <p className="text-xs font-semibold uppercase tracking-wide">Processo</p>
              <p><b className="text-marinho">{d.nos.filter((n) => n.tipo === 'tarefa' || n.tipo === 'subprocesso').length}</b> atividades · <b className="text-marinho">{d.nos.filter((n) => n.tipo === 'decisao').length}</b> decisões · <b className="text-marinho">{d.raias.length}</b> raias</p>
              <p className="text-xs">Selecione um elemento para ver e editar a documentação dele. Com um elemento selecionado, clicar na paleta já cria o próximo passo ligado a ele.</p>
            </div>
          )}
        </aside>
      </div>

      <ModalEtapas aberto={etapasAberto} onFechar={() => setEtapasAberto(false)} onGerar={gerarDeEtapas} />
    </div>
  );
}

function BotaoBarra({ rotulo, onClick, desabilitado, children }: { rotulo: string; onClick: () => void; desabilitado?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" title={rotulo} aria-label={rotulo} onClick={onClick} disabled={desabilitado}
      className="flex items-center rounded-md px-2 py-1 text-texto-sec hover:bg-lavanda hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent">{children}</button>
  );
}
const CampoProp = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => (
  <label className="block"><span className="mb-0.5 block text-xs font-medium text-texto-sec">{rotulo}</span>{children}</label>
);

/** Desenho de cada tipo de elemento (notação inspirada em BPMN, com visual limpo). */
function FormaNo({ no: n, miniatura }: { no: NoProcesso; miniatura?: boolean }) {
  const c = COR[n.tipo];
  const cx0 = n.x + n.w / 2, cy0 = n.y + n.h / 2, r = Math.min(n.w, n.h) / 2;
  const sombra = miniatura ? undefined : 'url(#sombra-proc)';
  const rotuloAbaixo = (n.tipo === 'inicio' || n.tipo === 'fim' || n.tipo === 'espera' || n.tipo === 'decisao') && !miniatura && n.texto;
  const linhasDentro = miniatura || rotuloAbaixo ? [] : quebrarTexto(n.texto, Math.max(8, Math.floor((n.w - 16) / 6.6)), Math.max(1, Math.floor((n.h - 8) / 15)));
  let forma: React.ReactNode;
  switch (n.tipo) {
    case 'inicio': forma = <circle cx={cx0} cy={cy0} r={r} fill={c.fundo} stroke={c.borda} strokeWidth={miniatura ? 1.5 : 2} filter={sombra} />; break;
    case 'fim': forma = <circle cx={cx0} cy={cy0} r={r} fill={c.fundo} stroke={c.borda} strokeWidth={miniatura ? 3 : 4.5} filter={sombra} />; break;
    case 'espera': forma = <g filter={sombra}>
      <circle cx={cx0} cy={cy0} r={r} fill={c.fundo} stroke={c.borda} strokeWidth={1.5} /><circle cx={cx0} cy={cy0} r={r - 4} fill="none" stroke={c.borda} strokeWidth={1.2} />
      <path d={`M${cx0},${cy0 - r * 0.5} V${cy0} L${cx0 + r * 0.35},${cy0 + r * 0.2}`} stroke={c.borda} strokeWidth={1.5} fill="none" strokeLinecap="round" /></g>; break;
    case 'decisao': forma = <g filter={sombra}>
      <path d={`M${cx0},${n.y} L${n.x + n.w},${cy0} L${cx0},${n.y + n.h} L${n.x},${cy0} Z`} fill={c.fundo} stroke={c.borda} strokeWidth={1.8} strokeLinejoin="round" />
      <path d={`M${cx0 - r * 0.3},${cy0 - r * 0.3} l${r * 0.6},${r * 0.6} m0,-${r * 0.6} l-${r * 0.6},${r * 0.6}`} stroke={c.borda} strokeWidth={2.2} strokeLinecap="round" /></g>; break;
    case 'documento': forma = <path filter={sombra} d={`M${n.x},${n.y + 4} q0,-4 4,-4 h${n.w - 8} q4,0 4,4 v${n.h - 14} c-${n.w / 4},-10 -${n.w / 2},14 -${n.w},4 z`} fill={c.fundo} stroke={c.borda} strokeWidth={1.5} />; break;
    case 'nota': forma = <g>
      <rect x={n.x} y={n.y} width={n.w} height={n.h} fill={miniatura ? 'transparent' : '#FFFFFF'} fillOpacity={0.6} />
      <path d={`M${n.x + 12},${n.y} H${n.x} V${n.y + n.h} H${n.x + 12}`} fill="none" stroke={c.borda} strokeWidth={1.5} /></g>; break;
    default: forma = <g filter={sombra}>
      <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={miniatura ? 5 : 10} fill={c.fundo} stroke={c.borda} strokeWidth={1.6} />
      {n.tipo === 'subprocesso' && <g><rect x={cx0 - 6} y={n.y + n.h - 14} width={12} height={12} rx={2} fill="#fff" stroke={c.borda} />
        <path d={`M${cx0 - 3},${n.y + n.h - 8} h6 M${cx0},${n.y + n.h - 11} v6`} stroke={c.borda} strokeWidth={1.3} /></g>}
      {!miniatura && n.responsavel && <text x={n.x + 8} y={n.y + 12} fontSize={9} fill="#868E96">{n.responsavel.slice(0, 22)}</text>}
      {!miniatura && n.doc && <circle cx={n.x + n.w - 9} cy={n.y + 9} r={3} fill="#7048E8"><title>Tem documentação</title></circle>}
    </g>;
  }
  const yTexto = cy0 - ((linhasDentro.length - 1) * 15) / 2 + 4 + (n.tipo === 'subprocesso' ? -4 : 0) + (n.responsavel && n.tipo !== 'nota' ? 4 : 0);
  return (
    <>
      {forma}
      {linhasDentro.length > 0 && (
        <text x={n.tipo === 'nota' ? n.x + 8 : cx0} y={yTexto} textAnchor={n.tipo === 'nota' ? 'start' : 'middle'} fontSize={12} fill={n.tipo === 'nota' ? '#495057' : '#1E1B4B'} fontStyle={n.tipo === 'nota' ? 'italic' : undefined} pointerEvents="none">
          {linhasDentro.map((l, i) => <tspan key={i} x={n.tipo === 'nota' ? n.x + 8 : cx0} dy={i ? 15 : 0}>{l}</tspan>)}
        </text>
      )}
      {rotuloAbaixo && (
        <text x={cx0} y={n.y + n.h + 14} textAnchor="middle" fontSize={11} fill="#343A40" pointerEvents="none">
          {quebrarTexto(n.texto, 22, 2).map((l, i) => <tspan key={i} x={cx0} dy={i ? 13 : 0}>{l}</tspan>)}
        </text>
      )}
    </>
  );
}

const EXEMPLO_ETAPAS = `Cliente: Envia o pedido
Vendas: Confere o cadastro
Vendas: ? Cliente aprovado no crédito
Financeiro: Libera o pedido
Expedição: Separa os itens
Expedição: [doc] Nota fiscal
Expedição: Entrega ao cliente`;

function ModalEtapas({ aberto, onFechar, onGerar }: { aberto: boolean; onFechar: () => void; onGerar: (t: string) => void }) {
  const [texto, setTexto] = useState('');
  return (
    <Modal titulo="Gerar o fluxo a partir de etapas" aberto={aberto} onFechar={onFechar} largura="max-w-2xl">
      <div className="space-y-3 text-sm">
        <p className="text-texto-sec">Escreva uma etapa por linha. O sistema desenha as raias, as tarefas e as setas para você ajustar depois.</p>
        <ul className="grid gap-1 rounded-lg bg-fundo p-3 text-xs text-texto-sec sm:grid-cols-3">
          <li><code className="text-marinho">Área: etapa</code><br />coloca a etapa na raia</li>
          <li><code className="text-marinho">? pergunta</code><br />vira uma decisão</li>
          <li><code className="text-marinho">[doc] nome</code><br />vira um documento</li>
        </ul>
        <Texto rows={9} maxLength={8000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={EXEMPLO_ETAPAS} className="font-mono text-xs" />
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="text-xs text-primary hover:underline" onClick={() => setTexto(EXEMPLO_ETAPAS)}>Usar o exemplo</button>
          <div className="flex gap-2"><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao disabled={!texto.trim()} onClick={() => onGerar(texto)}>Gerar desenho</Botao></div>
        </div>
        <p className="rounded-lg border border-dashed border-roxo/40 bg-lavanda/50 p-2 text-xs text-roxo">Em breve: descreva o processo com suas palavras e a IA (Claude) escreve estas etapas por você.</p>
      </div>
    </Modal>
  );
}
