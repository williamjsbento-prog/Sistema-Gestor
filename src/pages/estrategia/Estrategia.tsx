import { useState } from 'react';
import { Abas, CabecalhoPagina } from '@/components/ui';
import { ConstrutorMapa } from './ConstrutorMapa';
import { Identidade } from './Identidade';

export function Estrategia() {
  const [aba, setAba] = useState<'identidade' | 'mapa'>('mapa');
  return (
    <>
      <CabecalhoPagina titulo="Estratégia" subtitulo="Monte o mapa estratégico e ligue cada objetivo aos projetos que o impulsionam." />
      <Abas ativa={aba} onChange={setAba} abas={[{ id: 'identidade', rotulo: 'Identidade' }, { id: 'mapa', rotulo: 'Mapa' }]} />
      {aba === 'identidade' && <Identidade />}
      {aba === 'mapa' && <ConstrutorMapa />}
    </>
  );
}
