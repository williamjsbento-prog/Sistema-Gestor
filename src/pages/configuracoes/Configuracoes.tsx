import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useEu } from '@/auth/AuthProvider';
import { Abas, CabecalhoPagina, useAviso } from '@/components/ui';
import { podeConfigurar } from '@/domain/permissions';
import { carregarDadosExemplo, apagarDadosExemplo } from '@/seed/exemplo';
import { AbaEmpresa } from './AbaEmpresa';
import { AbaUsuarios } from './AbaUsuarios';
import { AbaNiveis } from './AbaNiveis';
import { AbaSetores } from './AbaSetores';
import { AbaAssinatura } from './AbaAssinatura';
import { AbaConsultoria } from './AbaConsultoria';

type Aba = 'empresa' | 'usuarios' | 'niveis' | 'setores' | 'assinatura' | 'consultoria';

export function Configuracoes() {
  const { eu } = useEu();
  const [params] = useSearchParams();
  const [aba, setAba] = useState<Aba>(() => (params.get('aba') as Aba) || 'empresa');
  const { erro, salvo } = useAviso();
  if (!podeConfigurar(eu)) return <Navigate to="/" replace />;

  const rodar = (fn: () => Promise<void>) => fn().then(salvo).catch((e) => erro((e as Error).message));

  return (
    <>
      <CabecalhoPagina titulo="Configurações" menu={[
        { rotulo: 'Carregar dados de exemplo', onClick: () => rodar(carregarDadosExemplo) },
        { rotulo: 'Apagar dados de exemplo', onClick: () => rodar(apagarDadosExemplo) },
      ]} />
      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: 'empresa', rotulo: 'Empresa' }, { id: 'usuarios', rotulo: 'Usuários' },
        { id: 'niveis', rotulo: 'Níveis e módulos' }, { id: 'setores', rotulo: 'Setores' },
        { id: 'assinatura', rotulo: 'Assinatura' }, { id: 'consultoria', rotulo: 'Consultoria' },
      ]} />
      {aba === 'empresa' && <AbaEmpresa />}
      {aba === 'usuarios' && <AbaUsuarios />}
      {aba === 'niveis' && <AbaNiveis />}
      {aba === 'setores' && <AbaSetores />}
      {aba === 'assinatura' && <AbaAssinatura />}
      {aba === 'consultoria' && <AbaConsultoria />}
    </>
  );
}
