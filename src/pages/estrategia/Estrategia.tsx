import { useState } from 'react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { Abas, CabecalhoPagina, Cartao, Pendente } from '@/components/ui';
import { ConstrutorMapa } from './ConstrutorMapa';

export function Estrategia() {
  const { empresa } = useEu();
  const [aba, setAba] = useState<'identidade' | 'mapa'>('mapa');
  const identidade = useTabela('identidade', { empresa_id: empresa.id }).dados[0];
  const { dados: valores } = useTabela('valores');

  return (
    <>
      <CabecalhoPagina titulo="Estratégia" subtitulo="Monte o mapa estratégico e ligue cada objetivo aos projetos que o impulsionam." />
      <Abas ativa={aba} onChange={setAba} abas={[{ id: 'identidade', rotulo: 'Identidade' }, { id: 'mapa', rotulo: 'Mapa' }]} />
      {aba === 'identidade' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Cartao><p className="text-sm font-semibold text-primary">Missão</p><p className="mt-1">{identidade?.missao || '—'}</p></Cartao>
          <Cartao><p className="text-sm font-semibold text-primary">Visão</p><p className="mt-1">{identidade?.visao || '—'}</p></Cartao>
          <Cartao className="md:col-span-2"><p className="text-sm font-semibold text-primary">Valores</p>
            <ul className="mt-1 flex flex-wrap gap-2">{[...valores].sort((a, b) => a.ordem - b.ordem).map((v) => <li key={v.id} className="rounded-full bg-lavanda px-3 py-1 text-sm">{v.nome}</li>)}</ul>
          </Cartao>
        </div>
      )}
      {aba === 'mapa' && <ConstrutorMapa />}
      {aba === 'identidade' && <Pendente etapa={2} itens={['Editar Missão, Visão, Valores (ordenável) e Propósito (Profissional) — só Administrador']} />}
    </>
  );
}
