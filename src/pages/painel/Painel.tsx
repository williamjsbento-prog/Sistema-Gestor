import { useEu } from '@/auth/AuthProvider';
import { CabecalhoPagina, Pendente } from '@/components/ui';
import { LogoEmpresa } from '@/components/layout/LogoEmpresa';

export function Painel() {
  const { empresa } = useEu();
  return (
    <>
      <CabecalhoPagina titulo={<span className="flex items-center gap-3"><LogoEmpresa empresa={empresa} tamanho={36} />Painel</span>} />
      <Pendente etapa={7} itens={[
        'Números do topo: planos e projetos em aberto, % conclusão geral, ações atrasadas, KPIs no vermelho',
        'Status por setor, % por responsável, concluídas × atrasadas por mês', 'Mini-mapa com faróis e "KPIs que precisam de atenção"',
        'Filtros e abas "Por setor"/"Por responsável" (Profissional)',
      ]} />
    </>
  );
}
