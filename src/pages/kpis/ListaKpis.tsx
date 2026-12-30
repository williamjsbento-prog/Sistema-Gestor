import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gauge, Plus } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela, useFiltroSalvo } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Ajuda, Botao, CabecalhoPagina, Cartao, FarolBolinha, GLOSSARIO, Selecao, TelaVazia } from '@/components/ui';
import { farolKpi, resultadoKpi, ultimoLancamento, type Farol } from '@/domain/calc';
import { podeCriarItens } from '@/domain/permissions';
import { fmtKpi } from '@/lib/format';
import { FormKpi } from './FormKpi';

export function ListaKpis() {
  const { eu } = useEu();
  const { dados: kpis, carregando } = useTabela('kpis');
  const { dados: lancs } = useTabela('kpi_lancamentos');
  const n = useNomes();
  const [f, setF] = useFiltroSalvo('kpis', { setor: '', farol: '', objetivo: '' });

  const linhas = useMemo(() => kpis.map((k) => {
    const ls = lancs.filter((l) => l.kpi_id === k.id);
    const u = ultimoLancamento(ls);
    return { k, farol: farolKpi(k, ls), resultado: u ? resultadoKpi(u, k.unidade) : null, meta: u?.meta ?? null };
  }).filter((l) => (!f.setor || l.k.setor_id === f.setor) && (!f.farol || l.farol === f.farol) && (!f.objetivo || l.k.objetivo_id === f.objetivo)),
  [kpis, lancs, f]);

  const [novo, setNovo] = useState(false);
  const botao = podeCriarItens(eu) && <Botao onClick={() => setNovo(true)}><Plus size={16} /> Novo KPI</Botao>;
  const form = novo && <FormKpi onFechar={() => setNovo(false)} />;

  if (!carregando && !kpis.length) {
    return (
      <>
        <CabecalhoPagina titulo="KPIs" />
        <TelaVazia icone={<Gauge size={28} />} titulo="Meça o que importa"
          texto="KPIs mostram, mês a mês, se a estratégia está dando resultado. Crie o primeiro e lance os resultados." acao={botao} />
        {form}
      </>
    );
  }

  return (
    <>
      <CabecalhoPagina titulo="KPIs" acao={botao} />
      <div className="mb-3 flex flex-wrap gap-2">
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.farol} onChange={(e) => setF({ ...f, farol: e.target.value as Farol | '' })}>
          <option value="">Todos os faróis</option><option value="verde">Verde</option><option value="amarelo">Amarelo</option><option value="vermelho">Vermelho</option><option value="cinza">Sem lançamento</option>
        </Selecao>
        <Selecao className="!w-auto" value={f.objetivo} onChange={(e) => setF({ ...f, objetivo: e.target.value })}>
          <option value="">Todos os objetivos</option>{n.objetivos.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}
        </Selecao>
      </div>
      <Cartao className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr><th className="p-3"><span className="flex items-center gap-1">Farol <Ajuda texto={GLOSSARIO.farol} /></span></th><th className="p-3">KPI</th><th className="p-3">Último resultado</th><th className="p-3">Meta</th><th className="p-3">Setor</th><th className="p-3">Responsável</th><th className="p-3">Objetivo</th></tr>
          </thead>
          <tbody>
            {linhas.map(({ k, farol, resultado, meta }) => (
              <tr key={k.id} className="border-t border-borda hover:bg-fundo">
                <td className="p-3"><FarolBolinha farol={farol} tamanho={12} /></td>
                <td className="p-3 font-medium"><Link to={`/kpis/${k.id}`} className="hover:text-primary">{k.nome}</Link><span className="ml-2 text-xs text-texto-sec">{k.referencia}</span></td>
                <td className="p-3">{fmtKpi(resultado, k.unidade)}</td>
                <td className="p-3">{fmtKpi(meta, k.unidade)}</td>
                <td className="p-3">{n.setor(k.setor_id)?.nome ?? '—'}</td>
                <td className="p-3">{n.pessoa(k.responsavel_id)}</td>
                <td className="p-3 text-texto-sec">{n.objetivo(k.objetivo_id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cartao>
      {form}
    </>
  );
}
