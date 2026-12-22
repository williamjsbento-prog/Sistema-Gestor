import { useParams } from 'react-router-dom';
import { CabecalhoPagina, FarolBolinha, Pendente } from '@/components/ui';
import { useTabela } from '@/hooks/useTabela';
import { farolKpi } from '@/domain/calc';

export function FichaKpi() {
  const { id = '' } = useParams();
  const kpi = useTabela('kpis', { id }).dados[0];
  const lancs = useTabela('kpi_lancamentos', { kpi_id: id }).dados;
  if (!kpi) return null;
  return (
    <>
      <CabecalhoPagina titulo={<span className="flex items-center gap-2"><FarolBolinha farol={farolKpi(kpi, lancs)} tamanho={14} />{kpi.nome}</span>} subtitulo={`${kpi.referencia} · ${kpi.unidade}`} />
      <Pendente etapa={3} itens={[
        'Aba Ficha técnica (todos os campos, edição na linha)',
        'Aba Lançamentos: grade de 12 meses, seletor de ano, média, mediana e gráfico resultado × meta',
        'Aba Análise crítica (Profissional) com "Criar plano de ação"',
      ]} />
    </>
  );
}
