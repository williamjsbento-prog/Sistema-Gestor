import { useState } from 'react';
import { Briefcase, Wallet, StickyNote, TrendingUp, Lock, UserRound } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { cx } from '@/components/ui';
import { fmtDataLonga } from '@/lib/format';
import { MeuTrabalho } from './MeuTrabalho';
import { MinhasFinancas } from './MinhasFinancas';
import { MinhasNotas } from './MinhasNotas';
import { MinhaCarreira } from './MinhaCarreira';
import { MeuRh } from './MeuRh';

type Aba = 'trabalho' | 'financas' | 'notas' | 'carreira' | 'rh';
const ABAS: { id: Aba; rotulo: string; icone: typeof Briefcase; cor: string }[] = [
  { id: 'trabalho', rotulo: 'Meu trabalho', icone: Briefcase, cor: '#EEF0FF' },
  { id: 'financas', rotulo: 'Finanças', icone: Wallet, cor: '#E6FCF5' },
  { id: 'notas', rotulo: 'Notas', icone: StickyNote, cor: '#FFF9DB' },
  { id: 'carreira', rotulo: 'Carreira', icone: TrendingUp, cor: '#F3F0FF' },
  { id: 'rh', rotulo: 'Meu RH', icone: UserRound, cor: '#E7F5FF' },
];

export function MeuEspaco() {
  const { eu } = useEu();
  const [aba, setAba] = useState<Aba>(() => (localStorage.getItem('meu-espaco:aba') as Aba) ?? 'trabalho');
  const trocar = (a: Aba) => { localStorage.setItem('meu-espaco:aba', a); setAba(a); };

  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold">Olá, {eu.nome.split(' ')[0]}</h1>
        <p className="text-sm text-texto-sec">{fmtDataLonga()}</p>
      </div>
      <div className="mb-5 grid grid-cols-5 gap-2 sm:gap-3">
        {ABAS.map(({ id, rotulo, icone: Icone, cor }) => (
          <button key={id} onClick={() => trocar(id)} style={{ background: cor }}
            className={cx('flex flex-col items-center gap-1.5 rounded-card py-3 text-xs font-medium sm:text-sm', aba === id ? 'ring-2 ring-primary' : 'opacity-80 hover:opacity-100')}>
            <Icone size={26} className="text-primary" /> {rotulo}
          </button>
        ))}
      </div>
      {aba === 'trabalho' && <MeuTrabalho />}
      {aba !== 'trabalho' && aba !== 'rh' && (
        <p className="flex items-center gap-1.5 text-xs text-texto-sec"><Lock size={12} /> Só você vê esta área.</p>
      )}
      {aba === 'financas' && <MinhasFinancas />}
      {aba === 'notas' && <MinhasNotas />}
      {aba === 'carreira' && <MinhaCarreira />}
      {aba === 'rh' && <MeuRh />}
    </>
  );
}
