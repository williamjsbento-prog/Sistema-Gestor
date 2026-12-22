import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, FolderKanban, Link2, Pencil, Plus, Spline, Trash2, X } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import {
  BarraProgresso, Botao, Cadeado, Campo, CampoLinha, Entrada, FarolBolinha, Modal, Selecao, Selo, Texto, cx, useAviso,
} from '@/components/ui';
import { farolKpi, farolObjetivo } from '@/domain/calc';
import { avancoObjetivo, podeLigar } from '@/domain/projetos';
import { podeEditarEstrategia, podeEditarIniciativa } from '@/domain/permissions';
import { temRecurso } from '@/domain/planos';
import { store } from '@/store';
import type { Objetivo, Perspectiva } from '@/types/db';
import { rotaDe, textoErro, useProjetos } from '@/pages/projetos/dados';

type Seta = { id: string; d: string; origem: string; destino: string };

/**
 * Construtor do mapa estratégico: perspectivas (faixas), objetivos (cartões),
 * setas de causa e efeito (SVG) e o vínculo de cada objetivo com os projetos que o impulsionam.
 */
export function ConstrutorMapa() {
  const { eu, plano } = useEu();
  const { erro, salvo } = useAviso();
  const [params, setParams] = useSearchParams();
  const { dados: perspectivasBrutas } = useTabela('perspectivas');
  const { dados: objetivos } = useTabela('objetivos');
  const { dados: relacoes } = useTabela('relacoes_objetivos');
  const { dados: kpis } = useTabela('kpis');
  const { dados: lancs } = useTabela('kpi_lancamentos');
  const { linhas: projetos } = useProjetos({ tipo: 'todos' });

  const admin = podeEditarEstrategia(eu);
  const pro = temRecurso(plano, 'setasMapa');
  const [editando, setEditando] = useState(false);
  const [conectando, setConectando] = useState<string | null | false>(false); // false = desligado; null = esperando origem
  const [destaque, setDestaque] = useState<string | null>(null);
  const [novoObj, setNovoObj] = useState<string | null>(null); // perspectiva onde criar
  const aberto = params.get('objetivo');
  const abrir = (id: string | null) => setParams(id ? { objetivo: id } : {}, { replace: true });

  const perspectivas = useMemo(() => [...perspectivasBrutas].sort((a, b) => a.ordem - b.ordem), [perspectivasBrutas]);
  const objsDe = useCallback((pid: string) => objetivos.filter((o) => o.perspectiva_id === pid).sort((a, b) => a.ordem - b.ordem), [objetivos]);
  const farolDe = (oid: string) => farolObjetivo(kpis.filter((k) => k.objetivo_id === oid).map((k) => farolKpi(k, lancs.filter((l) => l.kpi_id === k.id))));
  const projetosDe = useCallback((oid: string) => projetos.filter((l) => l.objetivos.includes(oid)), [projetos]);

  const tentar = (f: () => Promise<unknown>) => f().then(() => salvo()).catch((e) => erro(textoErro(e)));

  // ---------- Setas: posição real dos cartões ----------
  const area = useRef<HTMLDivElement>(null);
  const cartoes = useRef(new Map<string, HTMLElement>());
  const [setas, setSetas] = useState<Seta[]>([]);
  const medir = useCallback(() => {
    const base = area.current?.getBoundingClientRect();
    if (!base) return;
    const r = (id: string) => {
      const b = cartoes.current.get(id)?.getBoundingClientRect();
      return b && { x: b.left - base.left, y: b.top - base.top, w: b.width, h: b.height };
    };
    setSetas(relacoes.flatMap((rel) => {
      const a = r(rel.origem_id), b = r(rel.destino_id);
      if (!a || !b) return [];
      let d: string;
      if (Math.abs(a.y - b.y) < 10) { // mesma faixa: lado a lado
        const dir = b.x > a.x;
        const x1 = dir ? a.x + a.w : a.x, x2 = dir ? b.x : b.x + b.w, y1 = a.y + a.h / 2, y2 = b.y + b.h / 2;
        d = `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
      } else {
        const sobe = b.y < a.y; // causa embaixo, efeito em cima (padrão do BSC)
        const x1 = a.x + a.w / 2, y1 = sobe ? a.y : a.y + a.h, x2 = b.x + b.w / 2, y2 = sobe ? b.y + b.h : b.y;
        const meio = (y1 + y2) / 2;
        d = `M${x1},${y1} C${x1},${meio} ${x2},${meio} ${x2},${y2}`;
      }
      return [{ id: rel.id, d, origem: rel.origem_id, destino: rel.destino_id }];
    }));
  }, [relacoes]);
  useLayoutEffect(() => { medir(); }, [medir, objetivos, perspectivas, editando, projetos]);
  useEffect(() => {
    const ro = new ResizeObserver(medir);
    if (area.current) ro.observe(area.current);
    window.addEventListener('resize', medir);
    return () => { ro.disconnect(); window.removeEventListener('resize', medir); };
  }, [medir]);

  // ---------- Ações do construtor ----------
  async function novaPerspectiva() {
    const ordem = Math.max(0, ...perspectivas.map((p) => p.ordem)) + 1;
    await tentar(() => store.inserir('perspectivas', { nome: 'Nova perspectiva', ordem, cor: '#1C7ED6' }));
  }
  async function moverPerspectiva(p: Perspectiva, dir: -1 | 1) {
    const i = perspectivas.findIndex((x) => x.id === p.id), outra = perspectivas[i + dir];
    if (!outra) return;
    await tentar(async () => {
      await store.atualizar('perspectivas', { id: p.id }, { ordem: outra.ordem });
      await store.atualizar('perspectivas', { id: outra.id }, { ordem: p.ordem });
    });
  }
  async function excluirPerspectiva(p: Perspectiva) {
    if (objsDe(p.id).length) return erro('Mova ou exclua os objetivos desta perspectiva antes.');
    await tentar(() => store.remover('perspectivas', { id: p.id }));
  }
  async function moverObjetivo(o: Objetivo, dir: -1 | 1) {
    const lista = objsDe(o.perspectiva_id), i = lista.findIndex((x) => x.id === o.id), outro = lista[i + dir];
    if (!outro) return;
    // Ordens iguais (dados antigos) também trocam de lugar.
    const [a, b] = o.ordem === outro.ordem ? [i + dir, i] : [outro.ordem, o.ordem];
    await tentar(async () => {
      await store.atualizar('objetivos', { id: o.id }, { ordem: a });
      await store.atualizar('objetivos', { id: outro.id }, { ordem: b });
    });
  }
  async function clicarObjetivo(o: Objetivo) {
    if (conectando === false) return abrir(o.id);
    if (conectando === null) return setConectando(o.id);
    const motivo = podeLigar(conectando, o.id, relacoes);
    if (motivo) { erro(motivo); return; }
    await tentar(() => store.inserir('relacoes_objetivos', { origem_id: conectando, destino_id: o.id }));
    setConectando(null);
  }

  const ligadosAoDestaque = destaque ? new Set(relacoes.flatMap((r) => (r.origem_id === destaque || r.destino_id === destaque ? [r.origem_id, r.destino_id] : []))) : null;
  const relacionados = ligadosAoDestaque?.size ? ligadosAoDestaque : null;

  return (
    <>
      {/* Barra de ferramentas */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {admin && (
          <Botao variante={editando ? 'primario' : 'secundario'} onClick={() => { setEditando(!editando); setConectando(false); }}>
            <Pencil size={15} /> {editando ? 'Concluir edição' : 'Editar mapa'}
          </Botao>
        )}
        {admin && editando && (pro
          ? <Botao variante={conectando !== false ? 'primario' : 'secundario'} onClick={() => setConectando(conectando === false ? null : false)}>
              <Spline size={15} /> {conectando === false ? 'Desenhar setas' : 'Parar de desenhar'}
            </Botao>
          : <Cadeado travado inline />)}
        {admin && editando && (pro
          ? <Botao variante="secundario" onClick={novaPerspectiva}><Plus size={15} /> Perspectiva</Botao>
          : null)}
        <span className="ml-auto flex flex-wrap items-center gap-3 text-xs text-texto-sec">
          <span className="flex items-center gap-1"><FarolBolinha farol="verde" /> Farol dos KPIs</span>
          <span className="flex items-center gap-1"><FolderKanban size={13} /> Projetos e planos ligados · avanço médio</span>
        </span>
      </div>
      {conectando !== false && (
        <p className="mb-3 rounded-lg border border-primary/30 bg-lavanda px-3 py-2 text-sm text-marinho">
          {conectando === null ? 'Clique no objetivo de ORIGEM (a causa).' : <>Origem: <b>{objetivos.find((o) => o.id === conectando)?.titulo}</b>. Agora clique no objetivo de DESTINO (o efeito). <button className="ml-2 text-primary underline" onClick={() => setConectando(null)}>trocar origem</button></>}
          {' '}Clique numa seta para apagá-la.
        </p>
      )}

      {/* Mapa */}
      <div ref={area} className="relative space-y-6">
        {perspectivas.map((p, pi) => (
          <section key={p.id} className="flex overflow-hidden rounded-card border border-borda bg-white">
            <header className="flex w-44 shrink-0 flex-col justify-center gap-1 px-3 py-3 text-white" style={{ background: p.cor }}>
              {editando && pro
                ? <CampoLinha valor={p.nome} className="!text-white font-semibold placeholder:text-white/60" salvar={(v) => store.atualizar('perspectivas', { id: p.id }, { nome: v.trim() || p.nome })} />
                : <h3 className="text-sm font-semibold leading-tight">{p.nome}</h3>}
              <p className="text-xs text-white/80">{objsDe(p.id).length} objetivo(s)</p>
              {editando && (
                <div className="mt-1 flex items-center gap-1">
                  {pro && <input type="color" aria-label="Cor da perspectiva" value={p.cor} className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                    onChange={(e) => tentar(() => store.atualizar('perspectivas', { id: p.id }, { cor: e.target.value }))} />}
                  <button title="Subir" disabled={pi === 0} onClick={() => moverPerspectiva(p, -1)} className="rounded p-0.5 hover:bg-white/20 disabled:opacity-30"><ArrowUp size={14} /></button>
                  <button title="Descer" disabled={pi === perspectivas.length - 1} onClick={() => moverPerspectiva(p, 1)} className="rounded p-0.5 hover:bg-white/20 disabled:opacity-30"><ArrowDown size={14} /></button>
                  {pro && <button title="Excluir perspectiva" onClick={() => excluirPerspectiva(p)} className="rounded p-0.5 hover:bg-white/20"><Trash2 size={14} /></button>}
                </div>
              )}
            </header>
            <div className="flex flex-1 flex-wrap items-stretch gap-3 p-3">
              {objsDe(p.id).map((o, oi, lista) => {
                const projs = projetosDe(o.id);
                const avanco = avancoObjetivo(projs.map((l) => l.r));
                const apagado = relacionados && !relacionados.has(o.id) && destaque !== o.id;
                return (
                  <div key={o.id} ref={(el) => { if (el) cartoes.current.set(o.id, el); else cartoes.current.delete(o.id); }}
                    onMouseEnter={() => setDestaque(o.id)} onMouseLeave={() => setDestaque(null)}
                    className={cx('group relative z-[2] flex w-56 flex-col rounded-lg border bg-white p-3 text-sm shadow-sm transition',
                      conectando === o.id ? 'border-primary ring-2 ring-primary/30' : 'border-borda hover:border-primary',
                      apagado && 'opacity-40', aberto === o.id && 'ring-2 ring-roxo/40')}>
                    <button className="flex flex-1 items-start gap-2 text-left" onClick={() => clicarObjetivo(o)}>
                      <span className="mt-1"><FarolBolinha farol={farolDe(o.id)} /></span>
                      <span className="font-medium leading-snug">{o.titulo}</span>
                    </button>
                    <div className="mt-2 flex items-center gap-2 text-xs text-texto-sec">
                      <FolderKanban size={13} /> {projs.length}
                      {avanco !== null && <div className="flex-1"><BarraProgresso pct={avanco} cor={p.cor} /></div>}
                    </div>
                    {editando && (
                      <div className="absolute -top-2.5 right-2 hidden gap-0.5 rounded-md border border-borda bg-white px-1 shadow-sm group-hover:flex">
                        <button title="Para a esquerda" disabled={oi === 0} onClick={() => moverObjetivo(o, -1)} className="p-0.5 text-texto-sec hover:text-primary disabled:opacity-30"><ArrowLeft size={13} /></button>
                        <button title="Para a direita" disabled={oi === lista.length - 1} onClick={() => moverObjetivo(o, 1)} className="p-0.5 text-texto-sec hover:text-primary disabled:opacity-30"><ArrowRight size={13} /></button>
                        <button title="Editar" onClick={() => abrir(o.id)} className="p-0.5 text-texto-sec hover:text-primary"><Pencil size={13} /></button>
                      </div>
                    )}
                  </div>
                );
              })}
              {editando && (
                <button onClick={() => setNovoObj(p.id)} className="relative z-[2] flex w-56 items-center justify-center gap-1 rounded-lg border border-dashed border-borda p-3 text-sm text-texto-sec hover:border-primary hover:text-primary">
                  <Plus size={15} /> Objetivo
                </button>
              )}
              {!editando && !objsDe(p.id).length && <p className="self-center text-sm text-texto-sec">Sem objetivos.{admin && ' Clique em “Editar mapa” para criar.'}</p>}
            </div>
          </section>
        ))}

        {/* Setas de causa e efeito */}
        <svg className="pointer-events-none absolute inset-0 z-[3] h-full w-full overflow-visible">
          <defs>
            <marker id="ponta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="#1E1B4B" />
            </marker>
            <marker id="ponta-forte" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="#7048E8" />
            </marker>
          </defs>
          {setas.map((s) => {
            const forte = destaque && (s.origem === destaque || s.destino === destaque);
            return (
              <g key={s.id}>
                <path d={s.d} fill="none" stroke={forte ? '#7048E8' : '#1E1B4B'} strokeOpacity={destaque && !forte ? 0.12 : 0.55}
                  strokeWidth={forte ? 2.2 : 1.4} markerEnd={`url(#${forte ? 'ponta-forte' : 'ponta'})`} />
                {conectando !== false && (
                  <path d={s.d} fill="none" stroke="transparent" strokeWidth={14} className="pointer-events-auto cursor-pointer"
                    onClick={() => tentar(() => store.remover('relacoes_objetivos', { id: s.id }))}><title>Apagar seta</title></path>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {admin && editando && !pro && (
        <div className="mt-3"><Cadeado travado /></div>
      )}

      <NovoObjetivo perspectiva={novoObj} onFechar={() => setNovoObj(null)} ordem={novoObj ? objsDe(novoObj).length : 0} />
      {aberto && objetivos.some((o) => o.id === aberto) && (
        <PainelObjetivo objetivo={objetivos.find((o) => o.id === aberto)!} perspectivas={perspectivas} onFechar={() => abrir(null)}
          editavel={admin} pro={pro} />
      )}
    </>
  );
}

function NovoObjetivo({ perspectiva, ordem, onFechar }: { perspectiva: string | null; ordem: number; onFechar: () => void }) {
  const { erro, salvo } = useAviso();
  const [titulo, setTitulo] = useState('');
  useEffect(() => { if (perspectiva) setTitulo(''); }, [perspectiva]);
  async function criar(e: React.FormEvent) {
    e.preventDefault();
    try { await store.inserir('objetivos', { perspectiva_id: perspectiva!, titulo: titulo.trim(), ordem }); salvo(); onFechar(); }
    catch (e2) { erro(textoErro(e2)); }
  }
  return (
    <Modal titulo="Novo objetivo" aberto={!!perspectiva} onFechar={onFechar}>
      <form onSubmit={criar} className="space-y-4">
        <Campo rotulo="Objetivo" obrigatorio>
          <Entrada autoFocus required maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Aumentar a fidelização de clientes" />
        </Campo>
        <p className="text-xs text-texto-sec">Comece com um verbo no infinitivo. Depois ligue KPIs e projetos a ele.</p>
        <div className="flex justify-end gap-2"><Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao type="submit">Criar</Botao></div>
      </form>
    </Modal>
  );
}

/** Painel do objetivo: dados, setas de causa e efeito, KPIs e projetos ligados. */
function PainelObjetivo({ objetivo: o, perspectivas, onFechar, editavel, pro }: {
  objetivo: Objetivo; perspectivas: Perspectiva[]; onFechar: () => void; editavel: boolean; pro: boolean;
}) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro, salvo } = useAviso();
  const { dados: relacoes } = useTabela('relacoes_objetivos');
  const { dados: kpis } = useTabela('kpis');
  const { dados: lancs } = useTabela('kpi_lancamentos');
  const { linhas: projetos } = useProjetos({ tipo: 'todos' });
  const [descricao, setDescricao] = useState(o.descricao ?? '');
  const [novoProjeto, setNovoProjeto] = useState('');
  const [novaSeta, setNovaSeta] = useState('');
  useEffect(() => setDescricao(o.descricao ?? ''), [o.id, o.descricao]);

  const tentar = (f: () => Promise<unknown>) => f().then(() => salvo()).catch((e) => erro(textoErro(e)));
  const ligados = projetos.filter((l) => l.objetivos.includes(o.id));
  const livres = projetos.filter((l) => !l.objetivos.includes(o.id) && podeEditarIniciativa(eu, l.p));
  const efeitos = relacoes.filter((r) => r.origem_id === o.id);
  const causas = relacoes.filter((r) => r.destino_id === o.id);
  const kpisLigados = kpis.filter((k) => k.objetivo_id === o.id);
  const titulo = (id: string) => n.objetivos.find((x) => x.id === id)?.titulo ?? '—';
  const opcoesSeta = n.objetivos.filter((x) => !podeLigar(o.id, x.id, relacoes));

  async function excluir() {
    await tentar(async () => {
      await store.remover('relacoes_objetivos', { origem_id: o.id });
      await store.remover('relacoes_objetivos', { destino_id: o.id });
      await store.remover('iniciativa_objetivos', { objetivo_id: o.id });
      await store.remover('objetivos', { id: o.id });
    });
    onFechar();
  }

  return (
    <Modal titulo="Objetivo estratégico" aberto onFechar={onFechar} largura="max-w-2xl">
      <div className="space-y-5">
        <section className="space-y-3">
          {editavel ? <>
            <Campo rotulo="Título"><CampoLinha valor={o.titulo} className="!border-borda !text-base font-semibold" salvar={(v) => store.atualizar('objetivos', { id: o.id }, { titulo: v.trim() || o.titulo })} /></Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Perspectiva">
                <Selecao value={o.perspectiva_id} onChange={(e) => tentar(() => store.atualizar('objetivos', { id: o.id }, { perspectiva_id: e.target.value, ordem: 999 }))}>
                  {perspectivas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </Selecao>
              </Campo>
              <Campo rotulo="Responsável">
                <Selecao value={o.responsavel_id ?? ''} onChange={(e) => tentar(() => store.atualizar('objetivos', { id: o.id }, { responsavel_id: e.target.value || null }))}>
                  <option value="">—</option>{n.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </Selecao>
              </Campo>
            </div>
            <Campo rotulo="Descrição">
              <Texto maxLength={4000} value={descricao} onChange={(e) => setDescricao(e.target.value)}
                onBlur={() => descricao !== (o.descricao ?? '') && tentar(() => store.atualizar('objetivos', { id: o.id }, { descricao: descricao.trim() || null }))} />
            </Campo>
          </> : <>
            <h3 className="text-lg font-semibold">{o.titulo}</h3>
            <p className="text-sm text-texto-sec">{perspectivas.find((p) => p.id === o.perspectiva_id)?.nome} · Responsável: {n.pessoa(o.responsavel_id)}</p>
            {o.descricao && <p className="whitespace-pre-wrap text-sm">{o.descricao}</p>}
          </>}
        </section>

        <section>
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><FolderKanban size={15} className="text-primary" /> Projetos e planos que impulsionam este objetivo ({ligados.length})</h4>
          <ul className="divide-y divide-borda rounded-lg border border-borda">
            {ligados.map((l) => (
              <li key={l.p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Link to={rotaDe(l.p)} className="min-w-0 flex-1 truncate hover:text-primary"><span className="text-texto-sec">{l.p.codigo}</span> {l.p.nome}</Link>
                <div className="w-28"><BarraProgresso pct={l.r.pct} /></div>
                <Selo texto={l.r.prazo} />
                {podeEditarIniciativa(eu, l.p) && (
                  <button title="Desligar" className="text-texto-sec hover:text-farol-vermelho"
                    onClick={() => tentar(() => store.remover('iniciativa_objetivos', { iniciativa_id: l.p.id, objetivo_id: o.id }))}><X size={15} /></button>
                )}
              </li>
            ))}
            {!ligados.length && <li className="px-3 py-3 text-sm text-texto-sec">Nenhum projeto ou plano ligado ainda.</li>}
          </ul>
          {livres.length > 0 && (
            <div className="mt-2 flex gap-2">
              <Selecao value={novoProjeto} onChange={(e) => setNovoProjeto(e.target.value)}>
                <option value="">Ligar um projeto ou plano…</option>
                {livres.map((l) => <option key={l.p.id} value={l.p.id}>{l.p.codigo} · {l.p.nome}</option>)}
              </Selecao>
              <Botao variante="secundario" disabled={!novoProjeto}
                onClick={() => tentar(() => store.inserir('iniciativa_objetivos', { iniciativa_id: novoProjeto, objetivo_id: o.id })).then(() => setNovoProjeto(''))}>
                <Link2 size={15} /> Ligar
              </Botao>
            </div>
          )}
        </section>

        <section>
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Spline size={15} className="text-roxo" /> Causa e efeito</h4>
          {!pro ? <Cadeado travado /> : <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs text-texto-sec">É impulsionado por</p>
                <ul className="space-y-1 text-sm">{causas.map((r) => <li key={r.id} className="flex justify-between gap-2">← {titulo(r.origem_id)}
                  {editavel && <button className="text-texto-sec hover:text-farol-vermelho" title="Apagar seta" onClick={() => tentar(() => store.remover('relacoes_objetivos', { id: r.id }))}><X size={14} /></button>}</li>)}
                  {!causas.length && <li className="text-texto-sec">—</li>}</ul>
              </div>
              <div>
                <p className="mb-1 text-xs text-texto-sec">Contribui para</p>
                <ul className="space-y-1 text-sm">{efeitos.map((r) => <li key={r.id} className="flex justify-between gap-2">→ {titulo(r.destino_id)}
                  {editavel && <button className="text-texto-sec hover:text-farol-vermelho" title="Apagar seta" onClick={() => tentar(() => store.remover('relacoes_objetivos', { id: r.id }))}><X size={14} /></button>}</li>)}
                  {!efeitos.length && <li className="text-texto-sec">—</li>}</ul>
              </div>
            </div>
            {editavel && opcoesSeta.length > 0 && (
              <div className="mt-2 flex gap-2">
                <Selecao value={novaSeta} onChange={(e) => setNovaSeta(e.target.value)}>
                  <option value="">Contribui para…</option>
                  {opcoesSeta.map((x) => <option key={x.id} value={x.id}>{x.titulo}</option>)}
                </Selecao>
                <Botao variante="secundario" disabled={!novaSeta}
                  onClick={() => tentar(() => store.inserir('relacoes_objetivos', { origem_id: o.id, destino_id: novaSeta })).then(() => setNovaSeta(''))}>
                  <Plus size={15} /> Seta
                </Botao>
              </div>
            )}
          </>}
        </section>

        <section>
          <h4 className="mb-2 text-sm font-semibold">KPIs ligados ({kpisLigados.length})</h4>
          <ul className="space-y-1 text-sm">
            {kpisLigados.map((k) => <li key={k.id}><Link to={`/kpis/${k.id}`} className="flex items-center gap-2 hover:text-primary"><FarolBolinha farol={farolKpi(k, lancs.filter((l) => l.kpi_id === k.id))} /> {k.nome}</Link></li>)}
            {!kpisLigados.length && <li className="text-texto-sec">Nenhum KPI. Ligue pelo cadastro do KPI.</li>}
          </ul>
        </section>

        {editavel && (
          <div className="flex justify-between border-t border-borda pt-4">
            <Botao variante="fantasma" className="!text-farol-vermelho" onClick={excluir}><Trash2 size={15} /> Excluir objetivo</Botao>
            <Botao onClick={onFechar}>Fechar</Botao>
          </div>
        )}
      </div>
    </Modal>
  );
}
