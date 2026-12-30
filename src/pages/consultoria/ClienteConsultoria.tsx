import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { Abas, CabecalhoPagina, Cartao, Selecao } from '@/components/ui';
import { PainelDiagnosticos } from './Diagnosticos';
import { ListaAchados, ListaExpectativas } from './Listas';

type Aba = 'diagnostico' | 'achados' | 'expectativas';

/** Lado do cliente: acompanha o trabalho da consultoria (só leitura, menos criar plano e ligar KPI). */
export function ClienteConsultoria() {
  const { eu, empresa } = useEu();
  const { dados, carregando } = useTabela('consultoria_clientes');
  const vinculos = dados.filter((c) => c.cliente_empresa_id === empresa.id && c.vinculo_status === 'ativo');
  const [selId, setSelId] = useState('');
  const [aba, setAba] = useState<Aba>('diagnostico');
  const c = vinculos.find((x) => x.id === selId) ?? vinculos[0];
  const { dados: achados } = useTabela('consultoria_achados', { cliente_id: c?.id ?? '-' });
  const { dados: exps } = useTabela('consultoria_expectativas', { cliente_id: c?.id ?? '-' });

  if (carregando) return <div className="p-8 text-texto-sec">Carregando…</div>;
  if (!c) return (
    <>
      <CabecalhoPagina titulo="Consultoria" />
      <Cartao className="max-w-2xl text-center text-sm text-texto-sec">
        <Briefcase className="mx-auto mb-2 text-borda" size={32} />
        <p>Sua empresa não está vinculada a uma consultoria.</p>
        {eu.perfil === 'admin'
          ? <p className="mt-1">Se a consultoria enviou um código, cole em <Link to="/configuracoes?aba=consultoria" className="text-primary hover:underline">Configurações › Consultoria</Link>.</p>
          : <p className="mt-1">O Administrador da empresa aprova o acesso da consultoria em Configurações.</p>}
      </Cartao>
    </>
  );
  const equipe = [c.consultor_nome, c.apoio_nome].filter(Boolean).join(' e ');

  return (
    <>
      <CabecalhoPagina titulo={`Consultoria · ${c.consultora_nome ?? ''}`} subtitulo={`Acompanhe o diagnóstico, os achados e as expectativas.${equipe ? ` Consultoria com ${equipe}.` : ''}`} />
      {vinculos.length > 1 && (
        <Selecao className="mb-3 !w-auto" value={c.id} onChange={(e) => setSelId(e.target.value)}>
          {vinculos.map((v) => <option key={v.id} value={v.id}>{v.consultora_nome}</option>)}
        </Selecao>
      )}
      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: 'diagnostico', rotulo: 'Diagnóstico Raio-X' }, { id: 'achados', rotulo: `Achados (${achados.length})` }, { id: 'expectativas', rotulo: `Expectativas (${exps.length})` },
      ]} />
      <div className="mt-4">
        {aba === 'diagnostico' && <PainelDiagnosticos key={c.id} clienteId={c.id} editavel={false} />}
        {aba === 'achados' && <ListaAchados clienteId={c.id} achados={achados} editavel={false} modoCliente />}
        {aba === 'expectativas' && <ListaExpectativas clienteId={c.id} exps={exps} editavel={false} modoCliente />}
      </div>
    </>
  );
}
