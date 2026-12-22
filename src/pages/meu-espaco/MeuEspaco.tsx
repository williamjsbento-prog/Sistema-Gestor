import { useState } from 'react';
import { Briefcase, Wallet, StickyNote, TrendingUp, Lock } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { Pendente, cx } from '@/components/ui';
import { fmtDataLonga } from '@/lib/format';
import { MeuTrabalho } from './MeuTrabalho';

type Aba = 'trabalho' | 'financas' | 'notas' | 'carreira';
const ABAS: { id: Aba; rotulo: string; icone: typeof Briefcase; cor: string }[] = [
  { id: 'trabalho', rotulo: 'Meu trabalho', icone: Briefcase, cor: '#EEF0FF' },
  { id: 'financas', rotulo: 'Finanças', icone: Wallet, cor: '#E6FCF5' },
  { id: 'notas', rotulo: 'Notas', icone: StickyNote, cor: '#FFF9DB' },
  { id: 'carreira', rotulo: 'Carreira', icone: TrendingUp, cor: '#F3F0FF' },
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
      <div className="mb-5 grid grid-cols-4 gap-2 sm:gap-3">
        {ABAS.map(({ id, rotulo, icone: Icone, cor }) => (
          <button key={id} onClick={() => trocar(id)} style={{ background: cor }}
            className={cx('flex flex-col items-center gap-1.5 rounded-card py-3 text-xs font-medium sm:text-sm', aba === id ? 'ring-2 ring-primary' : 'opacity-80 hover:opacity-100')}>
            <Icone size={26} className="text-primary" /> {rotulo}
          </button>
        ))}
      </div>
      {aba === 'trabalho' && <MeuTrabalho />}
      {aba !== 'trabalho' && (
        <p className="flex items-center gap-1.5 text-xs text-texto-sec"><Lock size={12} /> Só você vê esta área.</p>
      )}
      {aba === 'financas' && <Pendente etapa={6} itens={['Seletor de mês; Receitas, Despesas e Saldo', '"+ Lançamento" curto; lista por dia; marcar pago', 'Rosca por categoria e barras de 6 meses', 'Metas de economia com "Guardar"', 'Recorrentes via rpc gerar_recorrentes (já pronto no banco)']} />}
      {aba === 'notas' && <Pendente etapa={6} itens={['Post-its em grade com 6 cores (CORES_NOTA)', 'Checklist, etiqueta, fixar, busca e filtro', 'Ligação opcional com plano ou projeto']} />}
      {aba === 'carreira' && <Pendente etapa={6} itens={['"Onde estou → Onde quero chegar"', 'Trilha de marcos', 'Competências com as 3 maiores lacunas (calc.maioresLacunas)', 'Quadro de metas de desenvolvimento', 'Três perguntas na primeira visita']} />}
    </>
  );
}
