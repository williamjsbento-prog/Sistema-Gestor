import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, IndentDecrease, IndentIncrease, Network, Plus, Trash2, Users, GanttChartSquare, ListTree, FileText } from 'lucide-react';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, Cartao, cx } from '@/components/ui';
import { DetalheTarefa } from '@/components/acoes/DetalheTarefa';
import { diasEntre, hojeISO } from '@/domain/calc';
import { NOME_DEP, ehUtil } from '@/domain/cronograma';
import { fmtData, MESES } from '@/lib/format';
import { store } from '@/store';
import type { Acao, Iniciativa } from '@/types/db';
import { useCronograma, type LinhaCrono } from './useCronograma';
import { RedeTarefas } from './RedeTarefas';
import { EapTarefas } from './EapTarefas';
import { UsoRecursos } from './UsoRecursos';
import { ColarExcel } from './ColarExcel';

type Vista = 'gantt' | 'rede' | 'eap' | 'recursos';
const ZOOM = { dia: 26, semana: 9, mes: 3 } as const;
const ALT = 36;

/** Cronograma no estilo ProjectLibre: grade + Gantt, rede, EAP e uso de recursos. */
export function Cronograma({ iniciativa }: { iniciativa: Iniciativa }) {
  const c = useCronograma(iniciativa);
  const n = useNomes();
  const [vista, setVista] = useState<Vista>('gantt');
  const [zoom, setZoom] = useState<keyof typeof ZOOM>('semana');
  const [sel, setSel] = useState<string | null>(null);
  const [aberta, setAberta] = useState<Acao | null>(null);
  const [colar, setColar] = useState(false);
  const [critico, setCritico] = useState(true);
  const selT = c.acoes.find((a) => a.id === sel) ?? null;
  const selNo = sel ? c.por.get(sel) : undefined;

  const teclas = (e: React.KeyboardEvent) => {
    if (!c.pode || !selT || (e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'Tab') { e.preventDefault(); if (e.shiftKey) c.avancar(selT); else c.recuar(selT); }
    if (e.key === 'Insert') { e.preventDefault(); c.nova('Nova tarefa', selT); }
  };

  return (
    <div onKeyDown={teclas}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-borda bg-white p-0.5 text-sm">
          {([['gantt', 'Gantt', GanttChartSquare], ['rede', 'Rede', Network], ['eap', 'EAP', ListTree], ['recursos', 'Uso de recursos', Users]] as const).map(([v, r, I]) => (
            <button key={v} onClick={() => setVista(v)} className={cx('flex items-center gap-1.5 rounded-md px-3 py-1', vista === v ? 'bg-primary text-white' : 'text-texto-sec hover:text-texto')}><I size={14} />{r}</button>
          ))}
        </div>
        {c.pode && (
          <div className="flex items-center gap-1">
            <Botao variante="secundario" onClick={() => c.nova('Nova tarefa', selT)}><Plus size={15} /> Tarefa</Botao>
            <Botao variante="secundario" onClick={() => setColar(true)}><ClipboardPaste size={15} /> Colar do Excel</Botao>
            <span className="mx-1 h-6 w-px bg-borda" />
            <Icone titulo="Avançar nível (Shift+Tab)" desab={!selNo?.paiId} onClick={() => selT && c.avancar(selT)}><IndentDecrease size={16} /></Icone>
            <Icone titulo="Recuar: vira subtarefa da de cima (Tab)" desab={!selT} onClick={() => selT && c.recuar(selT)}><IndentIncrease size={16} /></Icone>
            <Icone titulo="Subir" desab={!selT} onClick={() => selT && c.mover(selT, -1)}><ArrowUp size={16} /></Icone>
            <Icone titulo="Descer" desab={!selT} onClick={() => selT && c.mover(selT, 1)}><ArrowDown size={16} /></Icone>
            <Icone titulo="Notas e detalhes" desab={!selT} onClick={() => selT && setAberta(selT)}><FileText size={16} /></Icone>
            <Icone titulo="Excluir tarefa (e subtarefas)" desab={!selT} onClick={() => { if (selT && confirm(`Excluir "${selT.o_que}"${selNo?.mae ? ' e as subtarefas' : ''}?`)) { c.excluir(selT); setSel(null); } }}><Trash2 size={16} /></Icone>
          </div>
        )}
        {vista === 'gantt' && (
          <div className="ml-auto flex items-center gap-3 text-sm">
            <label className="flex items-center gap-1.5 text-texto-sec"><input type="checkbox" checked={critico} onChange={(e) => setCritico(e.target.checked)} /> Caminho crítico</label>
            <select className="rounded-md border border-borda bg-white px-2 py-1" value={zoom} onChange={(e) => setZoom(e.target.value as keyof typeof ZOOM)} aria-label="Escala">
              <option value="dia">Dias</option><option value="semana">Semanas</option><option value="mes">Meses</option>
            </select>
          </div>
        )}
      </div>

      {!c.linhas.length && !c.carregando ? (
        <Cartao className="py-10 text-center text-sm text-texto-sec">
          <GanttChartSquare className="mx-auto mb-2 text-borda" size={34} />
          Nenhuma tarefa ainda. {c.pode && <>Crie a primeira ou <button className="text-primary hover:underline" onClick={() => setColar(true)}>cole a lista do Excel / ProjectLibre</button>.</>}
        </Cartao>
      ) : vista === 'gantt' ? (
        <Gantt c={c} linhas={c.linhas} sel={sel} setSel={setSel} abrir={setAberta} px={ZOOM[zoom]} zoom={zoom} critico={critico} pessoa={n.pessoa} usuarios={n.usuarios} />
      ) : vista === 'rede' ? (
        <RedeTarefas linhas={c.linhas} deps={c.deps} abrir={(id) => setAberta(c.acoes.find((a) => a.id === id) ?? null)} />
      ) : vista === 'eap' ? (
        <EapTarefas linhas={c.linhas} titulo={`${iniciativa.codigo} · ${iniciativa.nome}`} abrir={(id) => setAberta(c.acoes.find((a) => a.id === id) ?? null)} />
      ) : (
        <UsoRecursos acoes={c.acoes} />
      )}

      {c.pode && vista === 'gantt' && c.linhas.length > 0 && (
        <p className="mt-2 text-xs text-texto-sec">
          Dica: selecione uma linha e use <kbd className="rounded border px-1">Tab</kbd> / <kbd className="rounded border px-1">Shift+Tab</kbd> para criar subtarefas.
          Em Antecessoras use o nº da linha: <b>3</b>, <b>3TI+2</b> (2 dias depois), <b>5II</b> (começam juntas). Datas em dias úteis; ao mudar uma tarefa, as seguintes se ajustam.
        </p>
      )}

      <DetalheTarefa acao={aberta} iniciativa={iniciativa} onFechar={() => setAberta(null)} />
      <ColarExcel aberto={colar} onFechar={() => setColar(false)} importar={c.importar} />
    </div>
  );
}

const Icone = ({ titulo, desab, onClick, children }: { titulo: string; desab?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button title={titulo} aria-label={titulo} disabled={desab} onClick={onClick}
    className="rounded-md p-1.5 text-texto-sec hover:bg-lavanda hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent">{children}</button>
);

/** Célula editável que salva ao sair (Enter confirma, Esc desfaz). Datas aparecem curtas e viram calendário ao clicar. */
function Celula({ valor, salvar, tipo = 'text', largura, desab, alinhar }: {
  valor: string; salvar: (v: string) => void; tipo?: 'text' | 'date'; largura: string; desab?: boolean; alinhar?: 'right';
}) {
  const [v, setV] = useState(valor);
  const [editando, setEditando] = useState(false);
  useEffect(() => setV(valor), [valor]);
  const curta = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : '—');
  if (desab) return <span className={cx('block truncate px-1.5 text-[13px]', largura, alinhar && 'text-right')}>{tipo === 'date' ? curta(valor) : valor || '—'}</span>;
  if (tipo === 'date' && !editando) return (
    <button type="button" onClick={() => setEditando(true)} className={cx('rounded border border-transparent px-1.5 py-0.5 text-left text-[13px] tabular-nums hover:border-borda', largura)}>{curta(valor)}</button>
  );
  return (
    <input type={tipo} value={v} autoFocus={tipo === 'date'} onChange={(e) => setV(e.target.value)}
      onBlur={() => { setEditando(false); if (v !== valor) salvar(v); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setV(valor); setEditando(false); } }}
      className={cx('rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[13px] hover:border-borda focus:border-primary focus:bg-white focus:outline-none', largura, alinhar && 'text-right', tipo === 'date' && 'absolute z-10 w-36 shadow')} />
  );
}

function Gantt({ c, linhas, sel, setSel, abrir, px, zoom, critico, pessoa, usuarios }: {
  c: ReturnType<typeof useCronograma>; linhas: LinhaCrono[]; sel: string | null; setSel: (id: string) => void; abrir: (a: Acao) => void;
  px: number; zoom: 'dia' | 'semana' | 'mes'; critico: boolean; pessoa: (id: string | null) => string; usuarios: { id: string; nome: string; ativo: boolean }[];
}) {
  const hoje = hojeISO();
  const { ini, dias } = useMemo(() => {
    const ds = linhas.flatMap((l) => [l.inicio, l.fim]).filter(Boolean) as string[];
    const a = [hoje, ...ds].reduce((m, d) => (d < m ? d : m)), b = [hoje, ...ds].reduce((m, d) => (d > m ? d : m));
    const i = new Date(`${a}T12:00:00Z`); i.setUTCDate(i.getUTCDate() - 7 - ((i.getUTCDay() + 6) % 7));
    const inicio = i.toISOString().slice(0, 10);
    return { ini: inicio, dias: Math.max(60, diasEntre(inicio, b) + 21) };
  }, [linhas, hoje]);
  const W = dias * px, H = linhas.length * ALT;
  const x = (d: string) => diasEntre(ini, d) * px;
  const yDe = new Map(linhas.map((l, i) => [l.no.t.id, i * ALT + ALT / 2]));

  const escala = useMemo(() => {
    const r: { x: number; w: number; t: string; sub?: boolean }[] = [];
    const d = new Date(`${ini}T12:00:00Z`);
    for (let i = 0; i < dias; i++) {
      const s = d.toISOString().slice(0, 10);
      if (zoom === 'dia') r.push({ x: i * px, w: px, t: String(d.getUTCDate()), sub: !ehUtil(s) });
      else if (zoom === 'semana' && d.getUTCDay() === 1) r.push({ x: i * px, w: 7 * px, t: `${d.getUTCDate()}/${d.getUTCMonth() + 1}` });
      else if (zoom === 'mes' && d.getUTCDate() === 1) r.push({ x: i * px, w: 30 * px, t: `${MESES[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` });
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return r;
  }, [ini, dias, px, zoom]);
  const meses = useMemo(() => {
    const r: { x: number; t: string }[] = []; const d = new Date(`${ini}T12:00:00Z`);
    for (let i = 0; i < dias; i++) { if (d.getUTCDate() === 1 || i === 0) r.push({ x: i * px, t: `${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()}` }); d.setUTCDate(d.getUTCDate() + 1); }
    return r;
  }, [ini, dias, px]);

  const pessoas = usuarios.filter((u) => u.ativo);
  const rolagem = useRef<HTMLDivElement>(null);
  useEffect(() => { if (rolagem.current) rolagem.current.scrollLeft = Math.max(0, x(hoje) - 160); }, [px, ini]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Cartao className="overflow-hidden p-0">
      <div className="flex">
        {/* Grade */}
        <div className="shrink-0 overflow-x-auto border-r border-borda" style={{ width: 'min(60%, 680px)' }}>
          <div className="min-w-[620px]">
            <div className="flex h-12 items-end border-b border-borda bg-fundo pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-texto-sec">
              <span className="w-8 text-center">#</span><span className="w-10">EAP</span><span className="flex-1">Tarefa</span>
              <span className="w-14 text-right">Dur.</span><span className="w-[76px] pl-2">Início</span><span className="w-[76px] pl-2">Término</span>
              <span className="w-16 pl-1.5" title="Antecessoras">Antec.</span><span className="w-24 pl-1.5">Responsável</span><span className="w-11 pr-2 text-right">%</span>
            </div>
            {linhas.map((l) => {
              const t = l.no.t; const mae = l.no.mae; const ativa = sel === t.id;
              const editavel = c.pode && !mae;
              return (
                <div key={t.id} onClick={() => setSel(t.id)} style={{ height: ALT }}
                  className={cx('flex items-center border-b border-borda/60 text-[13px]', ativa ? 'bg-lavanda' : 'hover:bg-fundo', mae && 'font-semibold')}>
                  <span className="w-8 text-center text-xs text-texto-sec">{l.no.linha}</span>
                  <span className="w-10 truncate text-xs text-texto-sec">{l.no.eap}</span>
                  <span className="flex min-w-0 flex-1 items-center" style={{ paddingLeft: l.no.nivel * 14 }}>
                    {t.marco && <span className="mr-1 text-roxo">◆</span>}
                    {c.pode
                      ? <Celula largura="w-full" valor={t.o_que} salvar={(v) => c.executar(() => store.atualizar('acoes', { id: t.id }, { o_que: v.trim() || t.o_que }))} />
                      : <button className="truncate text-left hover:text-primary" onClick={() => abrir(t)}>{t.o_que}</button>}
                  </span>
                  <span className="w-14"><Celula largura="w-full" alinhar="right" desab={!editavel} valor={`${l.duracao}d`} salvar={(v) => c.editarDatas(t, 'duracao', v)} /></span>
                  <span className="relative w-[76px] pl-1"><Celula tipo="date" largura="w-full" desab={!editavel} valor={l.inicio ?? ''} salvar={(v) => c.editarDatas(t, 'inicio', v)} /></span>
                  <span className="relative w-[76px] pl-1"><Celula tipo="date" largura="w-full" desab={!editavel} valor={l.fim ?? ''} salvar={(v) => c.editarDatas(t, 'fim', v)} /></span>
                  <span className="w-16 pl-1"><Celula largura="w-full" desab={!editavel} valor={l.antecessoras} salvar={(v) => c.editarAntecessoras(t, v)} /></span>
                  <span className="w-24 truncate pl-1">
                    {editavel ? (
                      <select className="w-full truncate rounded border border-transparent bg-transparent py-0.5 text-[13px] hover:border-borda" value={t.responsavel_id ?? ''}
                        onChange={(e) => c.executar(() => store.atualizar('acoes', { id: t.id }, { responsavel_id: e.target.value || null }))}>
                        <option value="">—</option>{pessoas.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                      </select>
                    ) : <span className="px-1.5 text-xs text-texto-sec">{mae ? '' : pessoa(t.responsavel_id)}</span>}
                  </span>
                  <span className="w-11 pr-2 text-right tabular-nums">{l.pct}%</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Gráfico */}
        <div ref={rolagem} className="min-w-0 flex-1 overflow-x-auto">
          <svg width={W} height={H + 48} className="block select-none" role="img" aria-label="Gráfico de Gantt">
            <defs>
              <marker id="seta" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#868E96" /></marker>
              <marker id="seta-c" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#E03131" /></marker>
            </defs>
            {meses.map((m, i) => <text key={i} x={m.x + 4} y={16} fontSize={11} fontWeight={600} fill="#1E1B4B">{m.t}</text>)}
            {escala.map((e, i) => (
              <g key={i}>
                {e.sub && <rect x={e.x} y={24} width={e.w} height={H + 24} fill="#F1F3F5" />}
                <line x1={e.x} x2={e.x} y1={24} y2={H + 48} stroke="#EEF0F4" />
                <text x={e.x + (zoom === 'dia' ? e.w / 2 : 3)} y={40} fontSize={10} fill="#868E96" textAnchor={zoom === 'dia' ? 'middle' : 'start'}>{e.t}</text>
              </g>
            ))}
            <line x1={0} x2={W} y1={47.5} y2={47.5} stroke="#E5E7EB" />
            <g transform="translate(0,48)">
              {linhas.map((l, i) => sel === l.no.t.id && <rect key="sel" x={0} y={i * ALT} width={W} height={ALT} fill="#EEF0FF" opacity={0.6} />)}
              <line x1={x(hoje) + px / 2} x2={x(hoje) + px / 2} y1={0} y2={H} stroke="#7048E8" strokeDasharray="4 3" />
              {/* Ligações */}
              {c.deps.map((d, i) => {
                const a = linhas.find((l) => l.no.t.id === d.antecessora_id), s = linhas.find((l) => l.no.t.id === d.acao_id);
                if (!a?.inicio || !s?.inicio) return null;
                const deFim = d.tipo === 'TI' || d.tipo === 'TT', paraFim = d.tipo === 'TT' || d.tipo === 'IT';
                const x1 = deFim ? x(a.fim ?? a.inicio) + px : x(a.inicio), y1 = yDe.get(a.no.t.id)!;
                const x2 = paraFim ? x(s.fim ?? s.inicio) + px : x(s.inicio), y2 = yDe.get(s.no.t.id)!;
                const crit = critico && a.folga !== undefined && a.folga <= 0 && s.folga !== undefined && s.folga <= 0;
                const mx = deFim && !paraFim ? Math.max(x1 + 8, Math.min(x2 - 8, x1 + 8)) : x1 + (deFim ? 8 : -8);
                return <path key={i} d={`M${x1},${y1} H${mx} V${y2} H${x2 + (paraFim ? 6 : -2)}`} fill="none" stroke={crit ? '#E03131' : '#868E96'} strokeWidth={1.2} markerEnd={`url(#${crit ? 'seta-c' : 'seta'})`} />;
              })}
              {/* Barras */}
              {linhas.map((l, i) => {
                if (!l.inicio) return null;
                const t = l.no.t; const y = i * ALT;
                const x0 = x(l.inicio), w = Math.max(px, (diasEntre(l.inicio, l.fim ?? l.inicio) + 1) * px);
                const crit = critico && !l.no.mae && l.folga !== undefined && l.folga <= 0;
                const atrasada = !l.no.mae && l.fim && l.fim < hoje && l.pct < 100;
                const titulo = `${t.o_que}\n${fmtData(l.inicio)} → ${fmtData(l.fim)} · ${l.duracao} dias úteis · ${l.pct}%${l.folga !== undefined ? ` · folga ${l.folga}d` : ''}`;
                if (t.marco) return (
                  <g key={t.id} onClick={() => setSel(t.id)} onDoubleClick={() => abrir(t)} className="cursor-pointer">
                    <title>{titulo}</title>
                    <rect x={x0 + px / 2 - 7} y={y + ALT / 2 - 7} width={14} height={14} transform={`rotate(45 ${x0 + px / 2} ${y + ALT / 2})`} fill={crit ? '#E03131' : '#7048E8'} />
                    <text x={x0 + px / 2 + 12} y={y + ALT / 2 + 4} fontSize={11} fill="#495057">{fmtData(l.inicio)}</text>
                  </g>
                );
                if (l.no.mae) return (
                  <g key={t.id} onClick={() => setSel(t.id)}>
                    <title>{titulo}</title>
                    <rect x={x0} y={y + 12} width={w} height={8} fill="#1E1B4B" rx={1} />
                    <path d={`M${x0},${y + 20} l0,6 l6,-6 z M${x0 + w},${y + 20} l0,6 l-6,-6 z`} fill="#1E1B4B" />
                  </g>
                );
                const cor = crit ? '#E03131' : atrasada ? '#F08C00' : '#3B5BDB';
                return (
                  <g key={t.id} onClick={() => setSel(t.id)} onDoubleClick={() => abrir(t)} className="cursor-pointer">
                    <title>{titulo}</title>
                    <rect x={x0} y={y + 9} width={w} height={18} rx={4} fill={cor} opacity={0.28} />
                    <rect x={x0} y={y + 9} width={(w * l.pct) / 100} height={18} rx={4} fill={cor} />
                    {w > 60 && <text x={x0 + w + 6} y={y + 22} fontSize={11} fill="#495057">{pessoa(t.responsavel_id) !== '—' ? pessoa(t.responsavel_id).split(' ')[0] : ''}</text>}
                    {w <= 60 && <text x={x0 + w + 6} y={y + 22} fontSize={11} fill="#495057">{t.o_que.slice(0, 24)}</text>}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>
      <div className="flex flex-wrap gap-4 border-t border-borda px-4 py-2 text-xs text-texto-sec">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm bg-primary" />Tarefa</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm bg-[#E03131]" />Caminho crítico</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm bg-[#F08C00]" />Atrasada</span>
        <span className="flex items-center gap-1.5"><i className="h-1.5 w-4 bg-marinho" />Tarefa-mãe</span>
        <span className="flex items-center gap-1.5"><span className="text-roxo">◆</span>Marco</span>
        <span className="flex items-center gap-1.5"><i className="h-3 w-px border-l border-dashed border-roxo" />Hoje</span>
        <span className="ml-auto">Ligações: {Object.entries(NOME_DEP).map(([k, v]) => `${k} = ${v}`).join(' · ')}</span>
      </div>
    </Cartao>
  );
}
