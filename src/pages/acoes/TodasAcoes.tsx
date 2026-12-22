import { CabecalhoPagina } from '@/components/ui';
import { TabelaAcoes } from '@/components/acoes/TabelaAcoes';

export function TodasAcoes() {
  return (
    <>
      <CabecalhoPagina titulo="Todas as Ações" subtitulo="Ações de planos e projetos. Marque ✓ para concluir; o % e o status andam juntos." />
      <TabelaAcoes chaveFiltro="todas" />
    </>
  );
}
