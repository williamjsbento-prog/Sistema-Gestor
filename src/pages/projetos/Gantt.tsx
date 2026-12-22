import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useFiltroSalvo } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Cartao, Selecao, cx } from '@/components/ui';
import { diasEntre } from '@/domain/calc';
import { fmtData, MESES } from '@/lib/format';
import { COR_ETAPA, COR_PRAZO, useProjetos, rotaDe, useModulo } from './dados';

const ESCALA = { ano: 2.4, trimestre: 7, mes: 22 } as const;
type Zoom = keyof typeof ESCALA;

export function Gantt() {
  const n = useNomes();
  const cfg = useModulo();
  const { linhas, hoje } = useProjetos();
  const [f, setF] = useFiltroSalvo(`${cfg.tipo}:gantt`, { zoom: 'trimestre' as Zoom, agrupar: 'setor', setor: '' });
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const px = ESCALA[f.zoom];

  const comDatas = linhas.filter((l) => l.r.inicio && l.r.fim && (!f.setor || l.p.setor_id === f.setor));
  const semDatas = linhas.length - linhas.filter((l) => l.r.inicio && l.r.fim).length;

  // Janela: do 1º dia do mês do início mais cedo ao fim do mês do término mais tarde (sempre inclui hoje).
  const { ini, fim } = useMemo(() => {
    const is = [hoje, ...comDatas.map((l) => l.r.inicio!)], fs = [hoje, ...comDatas.map((l) => l.r.fim!)];
    const a = is.reduce((m, d) => (d < m ? d : m)), b = fs.reduce((m, d) => (d > m ? d : m));
    const fimMes = new Date(Date.UTC(Number(b.slice(0, 4)), Number(b.slice(5, 7)), 0)).toISOString().slice(0, 10);
    return { ini: `${a.slice(0, 7)}-01`, fim: fimMes };
  }, [comDatas, hoje]);
  const largura = (diasEntre(ini, fim) + 1) * px;
  const x = (d: string) => diasEntre(ini, d) * px;

  const meses = useMemo(() => {
    const r: { rotulo: string; x: number; w: number }[] = [];
    for (let d = ini; d <= fim;) {
      const prox = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 1)).toISOString().slice(0, 10);
      const m = Number(d.slice(5, 7)) - 1;
      r.push({ rotulo: f.zoom === 'ano' ? MESES[m].slice(0, 1) + (m === 0 ? ` ${d.slice(2, 4)}` : '') : `${MESES[m]} ${d.slice(2, 4)}`, x: x(d), w: diasEntre(d, prox) * px });
      d = prox;
    }
    return r;
  }, [ini, fim, px, f.zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const grupos = useMemo(() => {
    const m = new Map<string, typeof comDatas>();
    for (const l of comDatas) {
      const g = f.agrupar === 'setor' ? n.setor(l.p.setor_id)?.nome ?? 'Sem setor' : f.agrupar === 'responsavel' ? n.pessoa(l.p.responsavel_id) : '';
      m.set(g, [...(m.get(g) ?? []), l]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));
  }, [comDatas, f.agrupar, n]);

  const alternar = (id: string) => setAbertos((s) => { const c = new Set(s); if (c.has(id)) c.delete(id); else c.add(id); return c; });
  const COL = 260;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-borda bg-white p-0.5 text-sm">
          {(['ano', 'trimestre', 'mes'] as Zoom[]).map((z) => (
            <button key={z} onClick={() => setF({ ...f, zoom: z })} className={cx('rounded-md px-3 py-1', f.zoom === z ? 'bg-primary text-white' : 'text-texto-sec hover:text-texto')}>
              {{ ano: 'Ano', trimestre: 'Trimestre', mes: 'Mês' }[z]}
            </button>
          ))}
        </div>
        <Selecao className="!w-auto" value={f.agrupar} onChange={(e) => setF({ ...f, agrupar: e.target.value })}>
          <option value="setor">Agrupar por setor</option><option value="responsavel">Agrupar por responsável</option><option value="">Sem agrupar</option>
        </Selecao>
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
        <span className="ml-auto flex items-center gap-3 text-xs text-texto-sec">
          {Object.entries(COR_PRAZO).filter(([k]) => k !== 'Sem data').map(([k, c]) => <span key={k} className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{k}</span>)}
        </span>
      </div>
      <Cartao className="overflow-x-auto p-0">
        <div style={{ width: COL + largura }} className="relative text-sm">
          {/* Cabeçalho de meses */}
          <div className="sticky top-0 z-10 flex border-b border-borda bg-fundo text-xs text-texto-sec">
            <div className="sticky left-0 z-20 shrink-0 border-r border-borda bg-fundo p-2 font-medium" style={{ width: COL }}>{cfg.singular === 'plano' ? 'Plano' : 'Projeto'}</div>
            <div className="relative h-8" style={{ width: largura }}>
              {meses.map((m) => <div key={m.x} className="absolute top-0 h-full border-l border-borda px-1 pt-2" style={{ left: m.x, width: m.w }}>{m.w > 18 && m.rotulo}</div>)}
            </div>
          </div>
          {/* Linha de hoje */}
          <div className="pointer-events-none absolute bottom-0 top-0 z-[5] w-px bg-farol-vermelho" style={{ left: COL + x(hoje) }} title={`Hoje · ${fmtData(hoje)}`} />
          {grupos.map(([g, ls]) => (
            <Fragment key={g}>
              {g && <div className="sticky left-0 border-b border-borda bg-lavanda/60 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-marinho" style={{ width: COL + largura }}>{g}</div>}
              {ls.map((l) => {
                const aberto = abertos.has(l.p.id);
                const cor = l.r.etapa === 'Cancelado' ? COR_ETAPA.Cancelado : COR_PRAZO[l.r.prazo];
                const dica = `${l.p.codigo} · ${l.p.nome}\n${fmtData(l.r.inicio)} a ${fmtData(l.r.fim)}\n${l.r.pct}% · ${l.r.etapa} · ${l.r.prazo}\nResponsável: ${n.pessoa(l.p.responsavel_id)}`;
                return (
                  <Fragment key={l.p.id}>
                    <div className="flex border-b border-borda hover:bg-fundo">
                      <div className="sticky left-0 z-[6] flex shrink-0 items-center gap-1 border-r border-borda bg-white p-2" style={{ width: COL }}>
                        <button aria-label="Mostrar tarefas" disabled={!l.acoes.length} onClick={() => alternar(l.p.id)} className="text-texto-sec disabled:opacity-20">
                          <ChevronRight size={15} className={cx('transition', aberto && 'rotate-90')} />
                        </button>
                        <Link to={rotaDe(l.p)} className="truncate hover:text-primary" title={l.p.nome}><span className="text-texto-sec">{l.p.codigo}</span> {l.p.nome}</Link>
                      </div>
                      <div className="relative h-9" style={{ width: largura }}>
                        <div title={dica} className="absolute top-2 h-5 overflow-hidden rounded" style={{ left: x(l.r.inicio!), width: Math.max(px, (diasEntre(l.r.inicio!, l.r.fim!) + 1) * px), background: `${cor}33`, border: `1px solid ${cor}` }}>
                          <div className="h-full" style={{ width: `${l.r.pct}%`, background: cor }} />
                          <span className="absolute inset-0 flex items-center px-1.5 text-[11px] font-medium text-marinho">{l.r.pct}%</span>
                        </div>
                      </div>
                    </div>
                    {aberto && l.acoes.filter((a) => a.inicio && a.fim).map((a) => (
                      <div key={a.id} className="flex border-b border-borda/60 bg-fundo/40 text-xs">
                        <div className="sticky left-0 z-[6] shrink-0 truncate border-r border-borda bg-fundo py-1.5 pl-9 pr-2 text-texto-sec" style={{ width: COL }} title={a.o_que}>{a.o_que}</div>
                        <div className="relative h-7" style={{ width: largura }}>
                          <div title={`${a.o_que}\n${fmtData(a.inicio)} a ${fmtData(a.fim)} · ${a.pct_conclusao}% · ${a.status}`}
                            className="absolute top-2 h-3 overflow-hidden rounded-sm bg-gray-200" style={{ left: x(a.inicio!), width: Math.max(px, (diasEntre(a.inicio!, a.fim!) + 1) * px) }}>
                            <div className="h-full" style={{ width: `${a.pct_conclusao}%`, background: a.status === 'Cancelado' ? '#ADB5BD' : a.fim! < hoje && a.pct_conclusao < 100 ? '#E03131' : '#7048E8' }} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </Fragment>
                );
              })}
            </Fragment>
          ))}
          {!comDatas.length && <p className="p-8 text-center text-texto-sec">Nenhum {cfg.singular} com datas para mostrar.</p>}
        </div>
      </Cartao>
      {semDatas > 0 && <p className="mt-2 text-xs text-texto-sec">{semDatas} {cfg.singular}(s) sem datas não aparecem no Gantt.</p>}
    </>
  );
}
