import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Briefcase, Link2, Plus, Search } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, CabecalhoPagina, Campo, Cartao, Entrada, Modal, Selecao, cx, useAviso } from '@/components/ui';
import { leituraPct, resumoRaioX } from '@/domain/raioX';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { StatusClienteConsultoria, VinculoStatus } from '@/types/db';

export const STATUS_CLIENTE: Record<StatusClienteConsultoria, { nome: string; cor: string }> = {
  prospect: { nome: 'Prospecção', cor: 'bg-gray-100 text-texto-sec' }, ativo: { nome: 'Em atendimento', cor: 'bg-green-100 text-green-800' },
  pausado: { nome: 'Pausado', cor: 'bg-amber-100 text-amber-800' }, encerrado: { nome: 'Encerrado', cor: 'bg-gray-200 text-texto-sec' },
};
export const VINCULO: Record<VinculoStatus, { nome: string; cor: string }> = {
  sem: { nome: 'Sem vínculo', cor: 'text-texto-sec' }, aguardando: { nome: 'Aguardando o cliente', cor: 'text-amber-700' },
  ativo: { nome: 'Vinculado', cor: 'text-green-700' }, revogado: { nome: 'Acesso encerrado', cor: 'text-red-700' },
};
const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Carteira de clientes da S.I. */
export function Carteira() {
  const { eu } = useEu();
  const n = useNomes();
  const { dados: clientes } = useTabela('consultoria_clientes');
  const { dados: diags } = useTabela('consultoria_diagnosticos');
  const { dados: resps } = useTabela('consultoria_respostas');
  const { dados: achados } = useTabela('consultoria_achados');
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState<'' | StatusClienteConsultoria>('');
  const [novo, setNovo] = useState(false);
  const meus = clientes.filter((c) => c.empresa_id === eu.empresa_id);

  const linhas = useMemo(() => meus
    .filter((c) => (!status || c.status === status) && (!busca || normal(`${c.nome} ${c.segmento ?? ''}`).includes(normal(busca))))
    .map((c) => {
      const ult = diags.filter((d) => d.cliente_id === c.id).sort((a, b) => b.data.localeCompare(a.data))[0];
      const geral = ult ? resumoRaioX(resps.filter((r) => r.diagnostico_id === ult.id), ult.pesos).geral : null;
      const abertos = achados.filter((a) => a.cliente_id === c.id && a.status === 'aberto').length;
      return { c, ult, geral, abertos };
    })
    .sort((a, b) => a.c.nome.localeCompare(b.c.nome, 'pt-BR')), [meus, diags, resps, achados, busca, status]);

  const ativos = meus.filter((c) => c.status === 'ativo').length;
  const vinculados = meus.filter((c) => c.vinculo_status === 'ativo').length;
  const meusComo = meus.filter((c) => c.consultor_id === eu.id || c.apoio_id === eu.id).length;

  return (
    <>
      <CabecalhoPagina titulo="Consultoria" subtitulo="Carteira de clientes, diagnósticos Raio-X, achados e expectativas."
        acao={['admin', 'gestor'].includes(eu.perfil) ? <Botao onClick={() => setNovo(true)}><Plus size={15} className="mr-1 inline" />Novo cliente</Botao> : undefined} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Clientes em atendimento', ativos], ['Vinculados ao Gestor', vinculados], ['Sob sua responsabilidade', meusComo], ['Achados em aberto', achados.filter((a) => a.empresa_id === eu.empresa_id && a.status === 'aberto').length]].map(([r, v]) => (
          <Cartao key={r as string}><p className="text-2xl font-semibold tabular-nums">{v}</p><p className="mt-1 text-xs text-texto-sec">{r}</p></Cartao>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
          <Entrada className="!w-72 pl-8" placeholder="Buscar cliente ou segmento" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Selecao className="!w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="">Todas as situações</option>{Object.entries(STATUS_CLIENTE).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
        </Selecao>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {linhas.map(({ c, ult, geral, abertos }) => (
          <Link key={c.id} to={`/consultoria/${c.id}`} className="block rounded-card border border-borda bg-white p-4 shadow-sm hover:border-primary">
            <div className="mb-1 flex items-start gap-2">
              <h3 className="flex-1 font-semibold text-marinho">{c.nome}</h3>
              <span className={cx('whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', STATUS_CLIENTE[c.status].cor)}>{STATUS_CLIENTE[c.status].nome}</span>
            </div>
            <p className="mb-3 text-xs text-texto-sec">{c.segmento || 'Segmento não informado'} · consultor: {n.pessoa(c.consultor_id)}{c.apoio_id ? ` · apoio: ${n.pessoa(c.apoio_id)}` : ''}</p>
            <div className="flex items-end justify-between gap-2 text-sm">
              <div>
                <p className="text-xs text-texto-sec">Maturidade {ult ? `(${ult.tipo === 'final' ? 'final' : ult.tipo === 'inicial' ? 'inicial' : 'acompanhamento'})` : ''}</p>
                <p className="text-xl font-semibold tabular-nums">{geral != null ? `${geral}%` : '—'} <span className="text-xs font-normal text-texto-sec">{geral != null ? leituraPct(geral) : 'sem Raio-X'}</span></p>
              </div>
              <div className="text-right text-xs">
                <p className={VINCULO[c.vinculo_status].cor}><Link2 size={12} className="mr-1 inline" />{VINCULO[c.vinculo_status].nome}</p>
                <p className="text-texto-sec">{abertos} achado{abertos === 1 ? '' : 's'} em aberto</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
      {!linhas.length && (
        <Cartao className="text-center text-sm text-texto-sec">
          <Briefcase className="mx-auto mb-2 text-borda" size={32} />
          {meus.length ? 'Nenhum cliente com esses filtros.' : 'Nenhum cliente ainda. Cadastre o primeiro cliente da S.I.'}
        </Cartao>
      )}
      {novo && <NovoCliente onFechar={() => setNovo(false)} />}
    </>
  );
}

function NovoCliente({ onFechar }: { onFechar: () => void }) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro } = useAviso();
  const ir = useNavigate();
  const [f, setF] = useState({ nome: '', segmento: '', cnpj: '', consultor_id: eu.id, apoio_id: '' });
  const equipe = n.usuarios.filter((u) => u.ativo && u.perfil !== 'leitor');
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const c = await store.inserir('consultoria_clientes', {
        nome: f.nome.trim().slice(0, 200), segmento: f.segmento.trim() || null, cnpj: f.cnpj.trim() || null,
        consultor_id: f.consultor_id || null, apoio_id: f.apoio_id || null, status: 'ativo', inicio: new Date().toISOString().slice(0, 10),
      });
      ir(`/consultoria/${c.id}`);
    } catch (er) { erro(textoErro(er)); }
  };
  return (
    <Modal titulo="Novo cliente" aberto onFechar={onFechar}>
      <form onSubmit={salvar} className="grid gap-3">
        <Campo rotulo="Nome da empresa" obrigatorio><Entrada required autoFocus maxLength={200} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Clínica ABC" /></Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Segmento"><Entrada maxLength={100} value={f.segmento} onChange={(e) => setF({ ...f, segmento: e.target.value })} placeholder="Ex.: Saúde" /></Campo>
          <Campo rotulo="CNPJ"><Entrada maxLength={20} value={f.cnpj} onChange={(e) => setF({ ...f, cnpj: e.target.value })} /></Campo>
          <Campo rotulo="Consultor responsável">
            <Selecao value={f.consultor_id} onChange={(e) => setF({ ...f, consultor_id: e.target.value })}><option value="">—</option>{equipe.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao>
          </Campo>
          <Campo rotulo="Consultor de apoio">
            <Selecao value={f.apoio_id} onChange={(e) => setF({ ...f, apoio_id: e.target.value })}><option value="">—</option>{equipe.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao>
          </Campo>
        </div>
        <div className="flex justify-end gap-2"><Botao variante="secundario" type="button" onClick={onFechar}>Cancelar</Botao><Botao type="submit" disabled={!f.nome.trim()}>Cadastrar</Botao></div>
      </form>
    </Modal>
  );
}
