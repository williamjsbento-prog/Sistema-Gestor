import { useMemo, useState } from 'react';
import { useNomes } from '@/hooks/useDadosBase';
import { Cartao, cx } from '@/components/ui';
import { hojeISO } from '@/domain/calc';
import { segundaDe, somarUteis, usoPorSemana } from '@/domain/cronograma';
import type { Acao } from '@/types/db';

/** Uso de recursos: dias de trabalho de cada responsável por semana (5 = semana cheia; acima disso, sobrecarga). */
export function UsoRecursos({ acoes }: { acoes: Acao[] }) {
  const n = useNomes();
  const [qtd, setQtd] = useState(12);
  const folhas = useMemo(() => { const maes = new Set(acoes.map((a) => a.pai_id).filter(Boolean)); return acoes.filter((a) => !maes.has(a.id)); }, [acoes]);
  const semanas = useMemo(() => {
    const ds = folhas.map((a) => a.inicio).filter(Boolean) as string[];
    let s = segundaDe(ds.length ? ds.reduce((a, b) => (a < b ? a : b)) : hojeISO());
    const r: string[] = []; for (let i = 0; i < qtd; i++) { r.push(s); s = somarUteis(s, 5); }
    return r;
  }, [folhas, qtd]);
  const uso = useMemo(() => usoPorSemana(folhas, semanas), [folhas, semanas]);
  const semDono = folhas.filter((a) => !a.responsavel_id && a.status !== 'Cancelado').length;
  const cor = (d: number) => (d === 0 ? '' : d > 5 ? 'bg-[#FFE3E3] text-[#C92A2A] font-semibold' : d >= 4 ? 'bg-[#DBE4FF] text-primary' : 'bg-lavanda text-texto');

  return (
    <Cartao className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead className="bg-fundo text-xs text-texto-sec">
          <tr><th className="px-4 py-2 text-left font-semibold">Responsável</th>
            {semanas.map((s) => <th key={s} className="px-1 py-2 text-center font-medium">{s.slice(8, 10)}/{s.slice(5, 7)}</th>)}
            <th className="px-3 py-2 text-right font-semibold">Total</th></tr>
        </thead>
        <tbody>
          {[...uso].sort((a, b) => n.pessoa(a[0]).localeCompare(n.pessoa(b[0]))).map(([id, ds]) => (
            <tr key={id} className="border-t border-borda">
              <td className="whitespace-nowrap px-4 py-2">{n.pessoa(id)}</td>
              {ds.map((d, i) => <td key={i} className="px-0.5 py-1 text-center"><span className={cx('block rounded py-1 text-xs tabular-nums', cor(d))}>{d || ''}</span></td>)}
              <td className="px-3 text-right tabular-nums">{ds.reduce((a, b) => a + b, 0)} d</td>
            </tr>
          ))}
          {!uso.size && <tr><td colSpan={semanas.length + 2} className="px-4 py-8 text-center text-texto-sec">Defina responsáveis e datas nas tarefas para ver a carga de cada pessoa.</td></tr>}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-4 border-t border-borda px-4 py-2 text-xs text-texto-sec">
        <span>Dias úteis de tarefa por semana. <b className="text-[#C92A2A]">Acima de 5</b> = sobrecarga (tarefas em paralelo).</span>
        {semDono > 0 && <span>{semDono} tarefa(s) sem responsável.</span>}
        <label className="ml-auto flex items-center gap-1.5">Semanas
          <select className="rounded border border-borda bg-white px-1 py-0.5" value={qtd} onChange={(e) => setQtd(Number(e.target.value))}>{[8, 12, 16, 26].map((q) => <option key={q}>{q}</option>)}</select></label>
      </div>
    </Cartao>
  );
}
