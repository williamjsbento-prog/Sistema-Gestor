import { Link } from 'react-router-dom';
import { Cartao, Selo } from '@/components/ui';
import { EXPLICACAO_QUADRANTE, type Quadrante } from '@/domain/calc';
import { COR_PRAZO, useProjetos, rotaDe } from './dados';

// Linhas = impacto (Alto em cima); colunas = esforço (Baixo à esquerda).
const GRADE: { q: Quadrante; fundo: string }[] = [
  { q: 'Rápido Ganho', fundo: 'bg-farol-verde/10' }, { q: 'Alta Prioridade', fundo: 'bg-primary/10' },
  { q: 'Baixa Prioridade', fundo: 'bg-gray-100' }, { q: 'On Hold', fundo: 'bg-farol-vermelho/10' },
];

export function MatrizPortfolio() {
  const { linhas } = useProjetos();
  const ativos = linhas.filter((l) => l.r.etapa !== 'Cancelado');
  const sem = ativos.filter((l) => !l.m?.quadrante);
  return (
    <>
      <div className="grid grid-cols-[28px_1fr_1fr] grid-rows-[auto_1fr_1fr] gap-2">
        <span />
        <p className="text-center text-xs font-semibold uppercase tracking-wide text-texto-sec">Esforço baixo</p>
        <p className="text-center text-xs font-semibold uppercase tracking-wide text-texto-sec">Esforço alto</p>
        {GRADE.map(({ q, fundo }, i) => (
          <div key={q} className="contents">
            {i % 2 === 0 && <p className="flex items-center justify-center text-xs font-semibold uppercase tracking-wide text-texto-sec [writing-mode:vertical-rl] rotate-180">{i === 0 ? 'Impacto alto' : 'Impacto baixo'}</p>}
            <div className={`min-h-48 rounded-card border border-borda p-3 ${fundo}`}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="font-semibold">{q}</h3>
                <span className="text-xs text-texto-sec">{ativos.filter((l) => l.m?.quadrante === q).length} projeto(s)</span>
              </div>
              <p className="mb-3 text-xs text-texto-sec">{EXPLICACAO_QUADRANTE[q]}</p>
              <div className="flex flex-wrap gap-1.5">
                {ativos.filter((l) => l.m?.quadrante === q).map((l) => (
                  <Link key={l.p.id} to={rotaDe(l.p)} title={`${l.r.pct}% · ${l.r.prazo}`}
                    className="flex items-center gap-1.5 rounded-full border border-borda bg-white px-2.5 py-1 text-xs hover:border-primary">
                    <i className="h-2 w-2 rounded-full" style={{ background: COR_PRAZO[l.r.prazo] }} />
                    {l.p.codigo} · {l.p.nome} <span className="text-texto-sec">{l.r.pct}%</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
      {sem.length > 0 && (
        <Cartao className="mt-3">
          <p className="mb-2 text-sm font-semibold">Sem matriz preenchida</p>
          <div className="flex flex-wrap gap-1.5">{sem.map((l) => <Link key={l.p.id} to={rotaDe(l.p)} className="hover:text-primary"><Selo texto={`${l.p.codigo} · ${l.p.nome}`} /></Link>)}</div>
        </Cartao>
      )}
    </>
  );
}
