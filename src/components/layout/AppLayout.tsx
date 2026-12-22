import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, Search, MoreHorizontal } from 'lucide-react';
import { useCallback, useState } from 'react';
import { limparDadosDaSessao, useInatividade } from '@/hooks/useInatividade';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { NOME_PERFIL } from '@/domain/permissions';
import { Avatar, cx } from '@/components/ui';
import { NAVEGACAO } from './navegacao';
import { LogoEmpresa } from './LogoEmpresa';
import { BuscaGlobal } from './BuscaGlobal';

export function AppLayout() {
  const { eu, empresa } = useEu();
  const navegar = useNavigate();
  const [maisAberto, setMaisAberto] = useState(false);
  const itens = NAVEGACAO.filter((i) => !i.soAdmin || eu.perfil === 'admin');
  const sair = useCallback(async (motivo?: 'inatividade') => {
    await store.sair();
    limparDadosDaSessao();
    navegar('/login', { replace: true, state: motivo ? { motivo } : undefined });
  }, [navegar]);
  useInatividade(useCallback(() => { void sair('inatividade'); }, [sair]));

  return (
    <div className="flex min-h-screen bg-fundo text-texto">
      {/* Barra lateral (desktop e tablet) */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-marinho text-white md:flex">
        <div className="flex items-center gap-3 px-4 py-5">
          <LogoEmpresa empresa={empresa} />
          <span className="truncate font-semibold">{empresa.nome}</span>
        </div>
        <button onClick={() => window.dispatchEvent(new Event('abrir-busca'))}
          className="mx-3 mb-3 flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm text-white/70 hover:bg-white/15">
          <Search size={15} /> Buscar <kbd className="ml-auto text-xs text-white/50">Ctrl K</kbd>
        </button>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2">
          {itens.map(({ rota, rotulo, icone: Icone }) => (
            <NavLink key={rota} to={rota} end={rota === '/'}
              className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm',
                isActive ? 'bg-lavanda font-medium text-primary' : 'text-white/80 hover:bg-white/10')}>
              <Icone size={18} /> {rotulo}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2 border-t border-white/10 p-3">
          <NavLink to="/perfil" className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 hover:bg-white/10">
            <Avatar nome={eu.nome} foto={eu.foto_url} />
            <span className="min-w-0">
              <span className="block truncate text-sm">{eu.nome}</span>
              <span className="block text-xs text-white/60">{NOME_PERFIL[eu.perfil]}</span>
            </span>
          </NavLink>
          <button onClick={() => sair()} title="Sair" className="rounded-lg p-2 text-white/70 hover:bg-white/10"><LogOut size={18} /></button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 pb-24 pt-5 md:px-8 md:pb-8">
        <Outlet />
      </main>

      {/* Menu inferior (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-borda bg-white md:hidden">
        {itens.filter((i) => i.noCelular).map(({ rota, rotulo, icone: Icone }) => (
          <NavLink key={rota} to={rota} end={rota === '/'}
            className={({ isActive }) => cx('flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]', isActive ? 'text-primary' : 'text-texto-sec')}>
            <Icone size={20} /> {rotulo}
          </NavLink>
        ))}
        <button onClick={() => setMaisAberto(!maisAberto)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-texto-sec">
          <MoreHorizontal size={20} /> Mais
        </button>
        {maisAberto && (
          <div className="absolute bottom-full right-2 mb-2 w-56 rounded-card border border-borda bg-white py-1 shadow-lg" onClick={() => setMaisAberto(false)}>
            {itens.filter((i) => !i.noCelular).map(({ rota, rotulo, icone: Icone }) => (
              <NavLink key={rota} to={rota} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-lavanda"><Icone size={18} /> {rotulo}</NavLink>
            ))}
            <NavLink to="/perfil" className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-lavanda"><Avatar nome={eu.nome} foto={eu.foto_url} tamanho={18} /> Meu perfil</NavLink>
            <button onClick={() => sair()} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm hover:bg-lavanda"><LogOut size={18} /> Sair</button>
          </div>
        )}
      </nav>

      <BuscaGlobal />
    </div>
  );
}
