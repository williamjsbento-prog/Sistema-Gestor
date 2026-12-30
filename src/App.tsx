import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { store } from '@/store';
import { AvisosProvider } from '@/components/ui';
import { AppLayout } from '@/components/layout/AppLayout';
import { Login, CriarConta, EsqueciSenha, DefinirSenha } from '@/pages/auth/Login';
import { MeuEspaco } from '@/pages/meu-espaco/MeuEspaco';
import { Painel } from '@/pages/painel/Painel';
import { Estrategia } from '@/pages/estrategia/Estrategia';
import { PrimeirosPassos } from '@/pages/estrategia/PrimeirosPassos';
import { ListaKpis } from '@/pages/kpis/ListaKpis';
import { FichaKpi } from '@/pages/kpis/FichaKpi';
import { ModuloProjetos } from '@/pages/projetos/ModuloProjetos';
import { DetalheProjeto } from '@/pages/projetos/DetalheProjeto';
import { TodasAcoes } from '@/pages/acoes/TodasAcoes';
import { ListaDocumentos } from '@/pages/documentos/ListaDocumentos';
import { DetalheDocumento } from '@/pages/documentos/DetalheDocumento';
import { EstudioKaizen } from '@/pages/kaizen/EstudioKaizen';
import { DetalheFerramenta } from '@/pages/kaizen/DetalheFerramenta';
import { ListaNc } from '@/pages/nc/ListaNc';
import { DetalheNc } from '@/pages/nc/DetalheNc';
import { Configuracoes } from '@/pages/configuracoes/Configuracoes';
import { Organograma } from '@/pages/organograma/Organograma';
import { Carteira } from '@/pages/consultoria/Carteira';
import { ClienteConsultoria } from '@/pages/consultoria/ClienteConsultoria';
import { DetalheCliente } from '@/pages/consultoria/DetalheCliente';
import { Financas } from '@/pages/financas/Financas';
import { RH } from '@/pages/rh/RH';
import { Inicio } from '@/pages/inicio/Inicio';
import { useEu } from '@/auth/AuthProvider';
import { Perfil } from '@/pages/perfil/Perfil';

/** Toda rota exige login; sessão expirada volta ao login. */
function ExigeLogin() {
  const { sessao, eu, empresa, carregando } = useAuth();
  const local = useLocation();
  if (carregando) return <div className="flex min-h-screen items-center justify-center text-texto-sec">Carregando…</div>;
  if (!sessao) return <Navigate to="/login" replace />;
  // Logado, mas sem usuário ativo: conta desativada pelo admin (a RLS já não devolve nada).
  if (!eu || !empresa) return <SemAcesso />;
  // Primeiro acesso do Administrador abre o assistente.
  if (eu.perfil === 'admin' && !eu.assistente_concluido && local.pathname === '/') return <Navigate to="/primeiros-passos" replace />;
  return <Outlet />;
}

function SemAcesso() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="max-w-md rounded-card border border-borda bg-white p-6 text-center">
        <h1 className="text-lg font-semibold">Sua conta está sem acesso</h1>
        <p className="mt-2 text-sm text-texto-sec">Ela foi desativada ou ainda não está ligada a uma empresa. Fale com o administrador.</p>
        <button className="mt-4 text-sm font-medium text-primary hover:underline"
          onClick={() => store.sair().then(() => location.assign('/login'))}>Sair</button>
      </div>
    </div>
  );
}

function Convite() {
  const { token } = useParams();
  return <DefinirSenha token={token} />;
}

export function App() {
  return (
    <AvisosProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/criar-conta" element={<CriarConta />} />
            <Route path="/esqueci-senha" element={<EsqueciSenha />} />
            <Route path="/redefinir-senha" element={<DefinirSenha />} />
            <Route path="/convite/:token" element={<Convite />} />

            <Route element={<ExigeLogin />}>
              <Route path="/primeiros-passos" element={<PrimeirosPassos />} />
              <Route element={<AppLayout />}>
                <Route index element={<Inicio />} />
                <Route path="meu-espaco" element={<MeuEspaco />} />
                <Route path="painel" element={<Painel />} />
                <Route path="estrategia" element={<Estrategia />} />
                <Route path="kpis" element={<ListaKpis />} />
                <Route path="kpis/:id" element={<FichaKpi />} />
                <Route path="planos" element={<ModuloProjetos key="plano" tipo="plano" />} />
                <Route path="planos/:id" element={<DetalheProjeto key="plano" tipo="plano" />} />
                <Route path="projetos" element={<ModuloProjetos key="projeto" tipo="projeto" />} />
                <Route path="projetos/:id" element={<DetalheProjeto key="projeto" tipo="projeto" />} />
                <Route path="acoes" element={<TodasAcoes />} />
                <Route path="documentos" element={<ListaDocumentos />} />
                <Route path="documentos/:id" element={<DetalheDocumento />} />
                <Route path="kaizen" element={<EstudioKaizen />} />
                <Route path="kaizen/:id" element={<DetalheFerramenta />} />
                <Route path="nao-conformidades" element={<ListaNc />} />
                <Route path="nao-conformidades/:id" element={<DetalheNc />} />
                <Route path="organograma" element={<Organograma />} />
                <Route path="financas" element={<Financas />} />
                <Route path="rh" element={<RH />} />
                <Route path="consultoria" element={<ConsultoriaInicio />} />
                <Route path="consultoria/:id" element={<DetalheCliente />} />
                <Route path="configuracoes" element={<Configuracoes />} />
                <Route path="perfil" element={<Perfil />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </AvisosProvider>
  );
}

/** A S.I. vê a carteira; o cliente vê o acompanhamento da consultoria dele. */
function ConsultoriaInicio() {
  const { empresa } = useEu();
  return empresa.consultoria ? <Carteira /> : <ClienteConsultoria />;
}
