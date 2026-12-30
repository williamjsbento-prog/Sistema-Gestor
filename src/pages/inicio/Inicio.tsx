import { Link } from 'react-router-dom';
import { useEu } from '@/auth/AuthProvider';
import { fmtDataLonga } from '@/lib/format';
import { GRUPOS, type ItemNav } from '@/components/layout/navegacao';
import { useNavegacao } from '@/components/layout/useNavegacao';

/** Início: os módulos em quadradinhos, agrupados como no menu. Cada pessoa vê só o que pode usar. */
export function Inicio() {
  const { eu } = useEu();
  const { itens, carregando } = useNavegacao();
  if (carregando) return null;
  const blocos: { titulo: string; itens: ItemNav[] }[] = [
    { titulo: 'Para você', itens: itens.filter((i) => i.rota === '/meu-espaco') },
    ...GRUPOS.map((g) => ({ titulo: g, itens: itens.filter((i) => i.grupo === g) })),
    { titulo: 'Gestão', itens: itens.filter((i) => !i.grupo && (i.financas || i.consultoria || i.rota === '/configuracoes')) },
  ].filter((b) => b.itens.length);
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold">Olá, {eu.nome.split(' ')[0]}</h1>
        <p className="text-sm text-texto-sec">{fmtDataLonga()} · Escolha um módulo para começar.</p>
      </div>
      <div className="space-y-6">
        {blocos.map((b) => (
          <section key={b.titulo}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-texto-sec">{b.titulo}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {b.itens.map(({ rota, rotulo, descricao, icone: Icone }) => (
                <Link key={rota} to={rota}
                  className="group flex flex-col gap-2 rounded-card border border-borda bg-white p-3 sm:gap-3 sm:p-4 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md">
                  <span className="flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-lavanda text-primary group-hover:bg-primary group-hover:text-white">
                    <Icone size={22} />
                  </span>
                  <span>
                    <span className="block font-semibold text-marinho">{rotulo}</span>
                    <span className="block text-xs text-texto-sec">{descricao}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
