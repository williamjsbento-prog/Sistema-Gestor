import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { FarolBolinha } from '@/components/ui';
import { farolKpi, resultadoKpi } from '@/domain/calc';
import { efeitoPlano } from '@/domain/projetos';
import { fmtKpi, MESES } from '@/lib/format';
import type { Acao, Kpi, KpiLancamento } from '@/types/db';

const eixo = { fontSize: 11, fill: '#6B7280' };
const rotulo = (ano: number, mes: number) => `${MESES[mes - 1]}/${String(ano).slice(2)}`;

/** KPI × plano: resultado e meta mês a mês, com o período do plano e as tarefas concluídas marcadas. */
export function GraficoKpiPlano({ kpi, lancs, inicio, fim, acoes }: {
  kpi: Kpi; lancs: KpiLancamento[]; inicio: string | null; fim: string | null; acoes: Acao[];
}) {
  const serie = [...lancs].sort((a, b) => a.ano * 12 + a.mes - (b.ano * 12 + b.mes)).slice(-15)
    .map((l) => ({ ano: l.ano, mes: l.mes, x: rotulo(l.ano, l.mes), resultado: resultadoKpi(l, kpi.unidade), meta: l.meta }));
  const efeito = efeitoPlano(serie, inicio, kpi.referencia);
  const doMes = (iso: string | null) => (iso ? rotulo(Number(iso.slice(0, 4)), Number(iso.slice(5, 7))) : null);
  const xs = serie.map((s) => s.x);
  const ini = doMes(inicio), f = doMes(fim);
  const concluidas = new Map<string, number>();
  for (const a of acoes) { const m = doMes(a.conclusao); if (m && xs.includes(m)) concluidas.set(m, (concluidas.get(m) ?? 0) + 1); }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <FarolBolinha farol={farolKpi(kpi, lancs)} />
        <Link to={`/kpis/${kpi.id}`} className="font-medium hover:text-primary">{kpi.nome}</Link>
        <span className="text-xs text-texto-sec">{kpi.referencia}</span>
        {efeito.melhorou !== null && (
          <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${efeito.melhorou ? 'bg-farol-verde/15 text-[#087F5B]' : 'bg-farol-vermelho/10 text-farol-vermelho'}`}>
            {efeito.melhorou ? 'Melhorou' : 'Não melhorou'} desde o início: {fmtKpi(efeito.antes, kpi.unidade)} → {fmtKpi(efeito.depois, kpi.unidade)}
          </span>
        )}
      </div>
      {!serie.length ? <p className="text-sm text-texto-sec">Sem resultados lançados ainda.</p> : (
        <div className="h-56">
          <ResponsiveContainer>
            <LineChart data={serie} margin={{ left: -10, right: 10, top: 10 }}>
              <CartesianGrid vertical={false} stroke="#EEF0F4" />
              <XAxis dataKey="x" tick={eixo} /><YAxis tick={eixo} />
              <Tooltip formatter={(v: number) => fmtKpi(v, kpi.unidade)} />
              <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span className="text-texto-sec">{v}</span>} />
              {ini && <ReferenceArea x1={xs.includes(ini) ? ini : xs[0]} x2={f && xs.includes(f) ? f : xs[xs.length - 1]} fill="#7048E8" fillOpacity={0.07}
                label={{ value: 'Período do plano', position: 'insideTopLeft', fontSize: 10, fill: '#7048E8' }} />}
              {[...concluidas].map(([m, q]) => <ReferenceLine key={m} x={m} stroke="#12B886" strokeDasharray="3 3"
                label={{ value: `✓${q}`, position: 'top', fontSize: 10, fill: '#087F5B' }} />)}
              <Line dataKey="meta" name="Meta" stroke="#ADB5BD" strokeDasharray="5 4" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line dataKey="resultado" name="Resultado" stroke="#3B5BDB" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
