import { useMemo } from 'react';
import { Cartao } from '@/components/ui';
import { fmtData } from '@/lib/format';
import type { Dep } from '@/domain/cronograma';
import type { LinhaCrono } from './useCronograma';

const LW = 190, LH = 84, GX = 56, GY = 22;

/** Diagrama de rede (PERT): cada tarefa é um nó, colunas pela ordem das antecessoras. Vermelho = caminho crítico. */
export function RedeTarefas({ linhas, deps, abrir }: { linhas: LinhaCrono[]; deps: Dep[]; abrir: (id: string) => void }) {
  const { nos, W, H } = useMemo(() => {
    const folhas = linhas.filter((l) => !l.no.mae);
    const ids = new Set(folhas.map((l) => l.no.t.id));
    const ants = new Map<string, string[]>();
    for (const d of deps) if (ids.has(d.acao_id) && ids.has(d.antecessora_id)) (ants.get(d.acao_id) ?? ants.set(d.acao_id, []).get(d.acao_id)!).push(d.antecessora_id);
    const col = new Map<string, number>();
    const nivel = (id: string, pilha = new Set<string>()): number => {
      if (col.has(id)) return col.get(id)!;
      if (pilha.has(id)) return 0; pilha.add(id);
      const v = Math.max(-1, ...(ants.get(id) ?? []).map((a) => nivel(a, pilha))) + 1;
      col.set(id, v); return v;
    };
    folhas.forEach((l) => nivel(l.no.t.id));
    const porCol = new Map<number, LinhaCrono[]>();
    for (const l of folhas) { const c = col.get(l.no.t.id)!; (porCol.get(c) ?? porCol.set(c, []).get(c)!).push(l); }
    const pos = new Map<string, { x: number; y: number; l: LinhaCrono }>();
    let maxL = 0;
    for (const [c, ls] of porCol) {
      ls.sort((a, b) => (a.inicio ?? '').localeCompare(b.inicio ?? '') || a.no.linha - b.no.linha);
      ls.forEach((l, i) => pos.set(l.no.t.id, { x: 16 + c * (LW + GX), y: 16 + i * (LH + GY), l }));
      maxL = Math.max(maxL, ls.length);
    }
    return { nos: pos, W: 32 + porCol.size * (LW + GX) - GX, H: 32 + maxL * (LH + GY) - GY };
  }, [linhas, deps]);

  const crit = (l: LinhaCrono) => l.folga !== undefined && l.folga <= 0;
  return (
    <Cartao className="overflow-auto p-0">
      <svg width={Math.max(W, 400)} height={Math.max(H, 120)} className="block" role="img" aria-label="Diagrama de rede">
        <defs><marker id="rede-seta" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#868E96" /></marker>
          <marker id="rede-seta-c" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#E03131" /></marker></defs>
        {deps.map((d, i) => {
          const a = nos.get(d.antecessora_id), s = nos.get(d.acao_id); if (!a || !s) return null;
          const c = crit(a.l) && crit(s.l);
          const x1 = a.x + LW, y1 = a.y + LH / 2, x2 = s.x, y2 = s.y + LH / 2, mx = (x1 + x2) / 2;
          return <path key={i} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 2},${y2}`} fill="none" stroke={c ? '#E03131' : '#ADB5BD'} strokeWidth={c ? 1.8 : 1.2} markerEnd={`url(#${c ? 'rede-seta-c' : 'rede-seta'})`} />;
        })}
        {[...nos.values()].map(({ x, y, l }) => {
          const c = crit(l); const t = l.no.t;
          return (
            <g key={t.id} transform={`translate(${x},${y})`} className="cursor-pointer" onClick={() => abrir(t.id)}>
              <rect width={LW} height={LH} rx={t.marco ? 22 : 8} fill="white" stroke={c ? '#E03131' : '#DEE2E6'} strokeWidth={c ? 2 : 1} />
              <rect width={(LW * l.pct) / 100} height={4} y={LH - 4} fill={l.pct >= 100 ? '#2F9E44' : '#3B5BDB'} rx={2} />
              <text x={10} y={20} fontSize={12} fontWeight={600} fill="#1E1B4B">{t.marco ? '◆ ' : ''}{t.o_que.length > 26 ? `${t.o_que.slice(0, 25)}…` : t.o_que}</text>
              <text x={10} y={38} fontSize={11} fill="#868E96">#{l.no.linha} · EAP {l.no.eap} · {l.duracao} d</text>
              <text x={10} y={55} fontSize={11} fill="#495057">{fmtData(l.inicio)} → {fmtData(l.fim)}</text>
              <text x={10} y={71} fontSize={11} fill={c ? '#E03131' : '#868E96'}>{l.pct}% · {l.folga === undefined ? 'sem datas' : c ? 'crítica' : `folga ${l.folga} d`}</text>
            </g>
          );
        })}
      </svg>
      <p className="border-t border-borda px-4 py-2 text-xs text-texto-sec">Colunas na ordem das antecessoras. Borda vermelha = caminho crítico (atrasar essa tarefa atrasa o projeto). Clique para ver detalhes e notas.</p>
    </Cartao>
  );
}
