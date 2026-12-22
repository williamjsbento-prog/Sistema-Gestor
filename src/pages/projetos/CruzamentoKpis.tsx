import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useFiltroSalvo } from '@/hooks/useTabela';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { BarraProgresso, Cartao, FarolBolinha, Selecao, cx } from '@/components/ui';
import { farolKpi, resultadoKpi, ultimoLancamento } from '@/domain/calc';
import { ORDEM_SITUACAO, efeitoPlano, situacaoKpiPlano, type SituacaoKpiPlano } from '@/domain/projetos';
import { fmtKpi } from '@/lib/format';
import { rotaDe, useProjetos } from './dados';

const ESTILO: Record<SituacaoKpiPlano, { cor: string; dica: string }> = {
  'Sem plano': { cor: 'bg-farol-vermelho/10 text-farol-vermelho', dica: 'Fora da meta e ninguém está atuando. Crie um plano.' },
  'Plano concluído sem efeito': { cor: 'bg-farol-amarelo/15 text-[#B07000]', dica: 'O plano terminou e o KPI continua fora. Reveja a causa (Ishikawa / 5 Porquês).' },
  'Plano em andamento': { cor: 'bg-primary/10 text-primary', dica: 'Fora da meta, com plano em execução.' },
  'Na meta': { cor: 'bg-farol-verde/15 text-[#087F5B]', dica: 'Dentro da meta.' },
  'Sem dados': { cor: 'bg-gray-100 text-texto-sec', dica: 'Sem resultado lançado.' },
};

/** Cruza cada KPI com os planos ligados: quem está fora da meta sem plano, que plano não surtiu efeito. */
export function CruzamentoKpis() {
  const n = useNomes();
  const { dados: kpis } = useTabela('kpis');
  const { dados: lancs } = useTabela('kpi_lancamentos');
  const { linhas } = useProjetos({ tipo: 'todos' });
  const [f, setF] = useFiltroSalvo('planos:cruzamento', { situacao: '', setor: '' });

  const linhasKpi = useMemo(() => kpis.map((k) => {
    const ls = lancs.filter((l) => l.kpi_id === k.id);
    const farol = farolKpi(k, ls);
    const planos = linhas.filter((l) => l.kpis.includes(k.id) && l.r.etapa !== 'Cancelado');
    const u = ultimoLancamento(ls);
    const serie = ls.map((l) => ({ ano: l.ano, mes: l.mes, resultado: resultadoKpi(l, k.unidade) }));
    const maisAntigo = planos.map((p) => p.r.inicio).filter(Boolean).sort()[0] ?? null;
    return { k, farol, planos, situacao: situacaoKpiPlano(farol, planos.map((p) => p.r)), u, efeito: efeitoPlano(serie, maisAntigo, k.referencia) };
  }).filter((l) => (!f.situacao || l.situacao === f.situacao) && (!f.setor || l.k.setor_id === f.setor))
    .sort((a, b) => ORDEM_SITUACAO.indexOf(a.situacao) - ORDEM_SITUACAO.indexOf(b.situacao)), [kpis, lancs, linhas, f]);

  const contagem = (s: SituacaoKpiPlano) => kpis.filter((k) => {
    const ls = lancs.filter((l) => l.kpi_id === k.id);
    return situacaoKpiPlano(farolKpi(k, ls), linhas.filter((l) => l.kpis.includes(k.id) && l.r.etapa !== 'Cancelado').map((p) => p.r)) === s;
  }).length;

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {ORDEM_SITUACAO.map((s) => (
          <button key={s} onClick={() => setF({ ...f, situacao: f.situacao === s ? '' : s })}
            className={cx('rounded-card border bg-white p-3 text-left transition hover:border-primary', f.situacao === s ? 'border-primary ring-2 ring-primary/20' : 'border-borda')}>
            <span className={cx('rounded-full px-2 py-0.5 text-xs font-medium', ESTILO[s].cor)}>{s}</span>
            <p className="mt-2 text-2xl font-semibold">{contagem(s)}</p>
            <p className="text-xs text-texto-sec">{ESTILO[s].dica}</p>
          </button>
        ))}
      </div>
      <div className="mb-3 flex gap-2">
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
      </div>
      <Cartao className="overflow-x-auto p-0">
        <table className="w-full min-w-[1000px] text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr><th className="p-3">KPI</th><th className="p-3">Último resultado</th><th className="p-3">Meta</th><th className="p-3">Situação</th>
              <th className="p-3">Planos e projetos ligados</th><th className="p-3">Efeito desde o início</th></tr>
          </thead>
          <tbody>
            {linhasKpi.map(({ k, farol, planos, situacao, u, efeito }) => (
              <tr key={k.id} className="border-t border-borda align-top hover:bg-fundo">
                <td className="p-3"><Link to={`/kpis/${k.id}`} className="flex items-center gap-2 font-medium hover:text-primary"><FarolBolinha farol={farol} />{k.nome}</Link>
                  <span className="ml-4 text-xs text-texto-sec">{n.setor(k.setor_id)?.nome ?? 'Sem setor'}</span></td>
                <td className="p-3">{u ? fmtKpi(resultadoKpi(u, k.unidade), k.unidade) : '—'}</td>
                <td className="p-3">{u?.meta != null ? fmtKpi(u.meta, k.unidade) : '—'}</td>
                <td className="p-3"><span className={cx('whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', ESTILO[situacao].cor)}>{situacao}</span></td>
                <td className="min-w-72 p-3">
                  {!planos.length && <span className="text-texto-sec">—</span>}
                  <ul className="space-y-1.5">{planos.map((l) => (
                    <li key={l.p.id} className="flex items-center gap-2">
                      <Link to={rotaDe(l.p)} className="min-w-0 flex-1 truncate hover:text-primary"><span className="text-texto-sec">{l.p.codigo}</span> {l.p.nome}</Link>
                      <div className="w-28"><BarraProgresso pct={l.r.pct} /></div>
                    </li>))}</ul>
                </td>
                <td className="p-3 text-xs">
                  {efeito.melhorou === null ? <span className="text-texto-sec">—</span>
                    : <span className={efeito.melhorou ? 'text-[#087F5B]' : 'text-farol-vermelho'}>{efeito.melhorou ? '▲ melhorou' : '▼ não melhorou'} ({fmtKpi(efeito.antes, k.unidade)} → {fmtKpi(efeito.depois, k.unidade)})</span>}
                </td>
              </tr>
            ))}
            {!linhasKpi.length && <tr><td colSpan={6} className="p-8 text-center text-texto-sec">Nenhum KPI nesta situação.</td></tr>}
          </tbody>
        </table>
      </Cartao>
    </>
  );
}
