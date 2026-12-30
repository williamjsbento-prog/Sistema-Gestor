import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Landmark } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { Abas, CabecalhoPagina, Cartao, Selecao, useAviso } from '@/components/ui';
import { anosComDados } from '@/domain/financas';
import { textoErro } from '@/pages/projetos/dados';
import { useEscopos } from './escopo';
import { PainelClientes, PainelContas, PainelDre, PainelFluxo, VisaoGeral } from './Paineis';
import { HistoricoImportacoes, ListaLancamentos, PlanoContas, garantirPlano } from './Cadastros';
import { Importar } from './Importar';
import { PainelOrcamento } from './Orcamento';

type Aba = 'geral' | 'orcamento' | 'dre' | 'fluxo' | 'contas' | 'clientes' | 'lancamentos' | 'importar' | 'plano';

/** Finanças: a visão financeira da empresa (ou de um cliente da carteira da S.I.). */
export function Financas() {
  const { eu, empresa } = useEu();
  const { escopos, carregando } = useEscopos();
  const [params, setParams] = useSearchParams();
  const escopo = escopos.find((e) => e.chave === params.get('de')) ?? escopos[0];
  const aba = (params.get('aba') as Aba) || 'geral';
  const ir = (p: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...p }, { replace: true });

  if (carregando) return <div className="p-8 text-texto-sec">Carregando…</div>;
  if (!escopo) return (
    <>
      <CabecalhoPagina titulo="Finanças" />
      <Cartao className="max-w-xl text-sm text-texto-sec">Finanças é para o Administrador e os Gestores{empresa.consultoria ? ', e para os consultores de cada cliente' : ''}. Seu perfil ({eu.perfil}) não tem acesso.</Cartao>
    </>
  );
  return (
    <>
      <CabecalhoPagina titulo="Finanças" subtitulo="DRE, orçamento, fluxo de caixa, contas a pagar e a receber e clientes, a partir dos arquivos do sistema financeiro."
        acao={escopos.length > 1 ? (
          <Selecao className="!w-auto" aria-label="De quem são os números" value={escopo.chave} onChange={(e) => ir({ de: e.target.value })}>
            {escopos.map((e) => <option key={e.chave} value={e.chave}>{e.rotulo} · {e.detalhe}</option>)}
          </Selecao>
        ) : undefined} />
      <Conteudo key={escopo.chave} clienteId={escopo.cliente_id} editavel={escopo.editavel} aba={aba} irAba={(a) => ir({ aba: a })} />
    </>
  );
}

function Conteudo({ clienteId, editavel, aba, irAba }: { clienteId: string | null; editavel: boolean; aba: Aba; irAba: (a: Aba) => void }) {
  const { empresa } = useEu();
  const { erro } = useAviso();
  const filtro = clienteId ? { cliente_id: clienteId } : { cliente_id: null, empresa_id: empresa.id };
  const { dados: lancs, carregando } = useTabela('financeiro_lancamentos', filtro);
  const { dados: cats } = useTabela('financeiro_categorias', filtro);
  const { dados: deparas } = useTabela('financeiro_depara', filtro);
  const { dados: modelos } = useTabela('financeiro_modelos', filtro);
  const { dados: imps } = useTabela('financeiro_importacoes', filtro);
  const anos = useMemo(() => anosComDados(lancs), [lancs]);
  const [ano, setAno] = useState<number>(() => new Date().getFullYear());
  useEffect(() => { if (anos.length && !anos.includes(ano)) setAno(anos[0]); }, [anos]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ao abrir a importação pela primeira vez, cria o plano de contas padrão (para ligar as categorias do arquivo).
  useEffect(() => {
    if (aba === 'importar' && editavel && !carregando && !cats.length) garantirPlano(clienteId, []).catch((e) => erro(textoErro(e)));
  }, [aba, editavel, carregando, cats.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const props = { lancs, cats, ano, editavel, irPara: (a: string) => irAba(a as Aba) };
  const vazio = !carregando && !lancs.length && aba !== 'importar' && aba !== 'plano' && aba !== 'orcamento';
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Abas<Aba> ativa={aba} onChange={irAba} abas={[
          { id: 'geral', rotulo: 'Visão geral' }, { id: 'dre', rotulo: 'DRE' }, { id: 'orcamento', rotulo: 'Orçamento' }, { id: 'fluxo', rotulo: 'Fluxo de caixa' }, { id: 'contas', rotulo: 'Contas' },
          { id: 'clientes', rotulo: 'Clientes' }, { id: 'lancamentos', rotulo: 'Lançamentos' },
          ...(editavel ? [{ id: 'importar' as const, rotulo: 'Importar' }] : []), { id: 'plano', rotulo: 'Plano de contas' },
        ]} />
        {!['importar', 'plano', 'orcamento'].includes(aba) && anos.length > 0 && (
          <Selecao className="ml-auto !w-auto" aria-label="Ano" value={ano} onChange={(e) => setAno(Number(e.target.value))}>
            {[...new Set([...anos, new Date().getFullYear()])].sort((a, b) => b - a).map((a) => <option key={a} value={a}>{a}</option>)}
          </Selecao>
        )}
      </div>
      {carregando && <p className="text-texto-sec">Carregando…</p>}
      {vazio && (
        <Cartao className="max-w-xl text-center text-sm text-texto-sec">
          <Landmark className="mx-auto mb-2 text-borda" size={32} />
          <p>Nenhum lançamento ainda.</p>
          {editavel ? <p className="mt-1">Comece em <button type="button" className="font-medium text-primary hover:underline" onClick={() => irAba('importar')}>Importar</button>: CSV ou Excel exportado do sistema financeiro ou do banco.</p>
            : <p className="mt-1">A consultoria ainda não importou os dados.</p>}
        </Cartao>
      )}
      {!carregando && !vazio && (
        <>
          {aba === 'geral' && <VisaoGeral {...props} />}
          {aba === 'dre' && <PainelDre {...props} />}
          {aba === 'orcamento' && <PainelOrcamento clienteId={clienteId} editavel={editavel} cats={cats} lancs={lancs} />}
          {aba === 'fluxo' && <PainelFluxo {...props} />}
          {aba === 'contas' && <PainelContas {...props} />}
          {aba === 'clientes' && <PainelClientes {...props} />}
          {aba === 'lancamentos' && <ListaLancamentos lancs={lancs} cats={cats} editavel={editavel} clienteId={clienteId} ano={ano} />}
          {aba === 'importar' && editavel && (
            <div className="space-y-4">
              <Importar clienteId={clienteId} cats={cats} deparas={deparas} modelos={modelos} aoConcluir={() => irAba('geral')} />
              <HistoricoImportacoes imps={imps} lancs={lancs} editavel={editavel} />
            </div>
          )}
          {aba === 'plano' && <PlanoContas cats={cats} deparas={deparas} lancs={lancs} editavel={editavel} clienteId={clienteId} />}
        </>
      )}
    </>
  );
}
