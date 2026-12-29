import { Cartao, cx } from '@/components/ui';
import { fmtData } from '@/lib/format';
import type { LinhaCrono } from './useCronograma';

/** Estrutura Analítica do Projeto: árvore de caixas com o projeto no topo e as entregas abaixo. */
export function EapTarefas({ linhas, titulo, abrir }: { linhas: LinhaCrono[]; titulo: string; abrir: (id: string) => void }) {
  const por = new Map(linhas.map((l) => [l.no.t.id, l]));
  const raizes = linhas.filter((l) => !l.no.paiId);
  const pctTotal = (() => {
    const fs = linhas.filter((l) => !l.no.mae && l.no.t.status !== 'Cancelado');
    const p = fs.reduce((s, l) => s + Math.max(1, l.duracao), 0);
    return p ? Math.round(fs.reduce((s, l) => s + l.pct * Math.max(1, l.duracao), 0) / p) : 0;
  })();

  const Caixa = ({ l }: { l: LinhaCrono }) => (
    <button onClick={() => abrir(l.no.t.id)}
      className={cx('w-44 rounded-lg border bg-white p-2.5 text-left shadow-sm transition hover:border-primary', l.no.mae ? 'border-marinho/30' : 'border-borda')}>
      <span className="block text-[11px] font-semibold text-primary">{l.no.eap}</span>
      <span className={cx('line-clamp-2 block text-[13px] leading-tight', l.no.mae && 'font-semibold')}>{l.no.t.marco ? '◆ ' : ''}{l.no.t.o_que}</span>
      <span className="mt-1.5 block h-1 overflow-hidden rounded bg-fundo"><i className="block h-full bg-primary" style={{ width: `${l.pct}%` }} /></span>
      <span className="mt-1 block text-[11px] text-texto-sec">{l.pct}% · {fmtData(l.fim)}</span>
    </button>
  );
  const Filhos = ({ ids }: { ids: string[] }) => (
    <ul className="ml-5 mt-2 space-y-2 border-l border-borda pl-4">
      {ids.map((id) => { const l = por.get(id)!; return (
        <li key={id} className="relative before:absolute before:-left-4 before:top-6 before:w-4 before:border-t before:border-borda">
          <Caixa l={l} />{l.no.filhos.length > 0 && <Filhos ids={l.no.filhos} />}
        </li>); })}
    </ul>
  );

  return (
    <Cartao className="overflow-x-auto">
      <div className="mx-auto mb-4 w-fit rounded-xl bg-marinho px-5 py-3 text-center text-white">
        <p className="text-sm font-semibold">{titulo}</p><p className="text-xs opacity-80">{pctTotal}% concluído</p>
      </div>
      <div className="flex min-w-fit justify-center gap-6 border-t border-borda pt-4">
        {raizes.map((l) => (
          <div key={l.no.t.id} className="shrink-0">
            <Caixa l={l} />{l.no.filhos.length > 0 && <Filhos ids={l.no.filhos} />}
          </div>
        ))}
      </div>
    </Cartao>
  );
}
