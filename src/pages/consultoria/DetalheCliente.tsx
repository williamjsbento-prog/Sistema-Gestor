import { useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Copy, Lock, Trash2 } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Abas, Botao, CampoLinha, Cartao, MenuMais, Texto, cx, useAviso } from '@/components/ui';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { ConsultoriaCliente } from '@/types/db';
import { STATUS_CLIENTE, VINCULO } from './Carteira';
import { PainelDiagnosticos } from './Diagnosticos';
import { ListaAchados, ListaExpectativas } from './Listas';

type Aba = 'geral' | 'diagnostico' | 'achados' | 'expectativas' | 'notas';
const dataHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

export function DetalheCliente() {
  const { id = '' } = useParams();
  const { empresa } = useEu();
  const { dados, carregando } = useTabela('consultoria_clientes', { id });
  if (!empresa.consultoria) return <Navigate to="/consultoria" replace />;
  if (carregando) return <div className="p-8 text-texto-sec">Carregando…</div>;
  const c = dados.find((x) => x.empresa_id === empresa.id);
  if (!c) return <Cartao><p className="mb-2">Cliente não encontrado.</p><Link to="/consultoria" className="text-primary">Voltar à carteira</Link></Cartao>;
  return <Cliente key={c.id} c={c} />;
}

function Cliente({ c }: { c: ConsultoriaCliente }) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro } = useAviso();
  const [params, setParams] = useSearchParams();
  const aba = (params.get('aba') as Aba) || 'geral';
  const { dados: achados } = useTabela('consultoria_achados', { cliente_id: c.id });
  const { dados: exps } = useTabela('consultoria_expectativas', { cliente_id: c.id });
  const editavel = eu.perfil !== 'leitor' && (eu.perfil === 'admin' || c.consultor_id === eu.id || c.apoio_id === eu.id);
  const mudar = (p: Partial<ConsultoriaCliente>) => store.atualizar('consultoria_clientes', { id: c.id }, p).catch((e) => erro(textoErro(e)));
  const apagar = async () => {
    if (!confirm(`Apagar "${c.nome}" com diagnósticos, achados, expectativas e anotações? Isso não apaga nada no Gestor do cliente.`)) return;
    try { await store.remover('consultoria_clientes', { id: c.id }); history.back(); } catch (e) { erro(textoErro(e)); }
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-start gap-3">
        <Link to="/consultoria" className="mt-1 rounded-lg p-1.5 text-texto-sec hover:bg-lavanda" aria-label="Voltar"><ArrowLeft size={18} /></Link>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-xs text-texto-sec">
            <span className={cx('rounded-full px-2 py-0.5 font-medium', STATUS_CLIENTE[c.status].cor)}>{STATUS_CLIENTE[c.status].nome}</span>
            <span className={VINCULO[c.vinculo_status].cor}>{VINCULO[c.vinculo_status].nome}</span>
            {c.segmento && <span>· {c.segmento}</span>}
          </p>
          <div className="text-xl font-semibold">{editavel ? <CampoLinha valor={c.nome} salvar={async (v) => { await mudar({ nome: v.trim() || c.nome }); }} /> : c.nome}</div>
        </div>
        {eu.perfil === 'admin' && <MenuMais itens={[{ rotulo: 'Apagar cliente', onClick: apagar }]} />}
      </div>
      {!editavel && <p className="mb-3 text-sm text-amber-700">Você vê este cliente, mas só o Administrador e os consultores dele podem editar.</p>}

      <Abas<Aba> ativa={aba} onChange={(a) => setParams({ aba: a }, { replace: true })} abas={[
        { id: 'geral', rotulo: 'Visão geral' }, { id: 'diagnostico', rotulo: 'Diagnóstico Raio-X' },
        { id: 'achados', rotulo: `Achados (${achados.length})` }, { id: 'expectativas', rotulo: `Expectativas (${exps.length})` },
        { id: 'notas', rotulo: <><Lock size={13} className="mr-1 inline" />Anotações internas</> },
      ]} />
      <div className="mt-4">
        {aba === 'geral' && <VisaoGeral c={c} editavel={editavel} mudar={mudar} equipe={n.usuarios.filter((u) => u.ativo && u.perfil !== 'leitor')} />}
        {aba === 'diagnostico' && <PainelDiagnosticos clienteId={c.id} editavel={editavel} />}
        {aba === 'achados' && <ListaAchados clienteId={c.id} achados={achados} editavel={editavel} />}
        {aba === 'expectativas' && <ListaExpectativas clienteId={c.id} exps={exps} editavel={editavel} />}
        {aba === 'notas' && <Notas clienteId={c.id} editavel={editavel} />}
      </div>
    </>
  );
}

function VisaoGeral({ c, editavel, mudar, equipe }: { c: ConsultoriaCliente; editavel: boolean; mudar: (p: Partial<ConsultoriaCliente>) => Promise<unknown>; equipe: { id: string; nome: string }[] }) {
  const { erro, feito } = useAviso();
  const linha = (rotulo: string, campo: keyof ConsultoriaCliente, tipo: 'text' | 'number' | 'date' = 'text') => (
    <div className="grid grid-cols-[10rem_1fr] items-center gap-2 border-t border-borda py-1.5 text-sm first:border-0">
      <span className="text-texto-sec">{rotulo}</span>
      <CampoLinha tipo={tipo} desabilitado={!editavel} valor={(c[campo] as string | number | null) ?? ''}
        salvar={async (v) => { await mudar({ [campo]: tipo === 'number' ? (v ? Number(v) : null) : v.trim() || null }); }} />
    </div>
  );
  const sel = (rotulo: string, campo: 'consultor_id' | 'apoio_id') => (
    <div className="grid grid-cols-[10rem_1fr] items-center gap-2 border-t border-borda py-1.5 text-sm">
      <span className="text-texto-sec">{rotulo}</span>
      <select disabled={!editavel} value={c[campo] ?? ''} onChange={(e) => mudar({ [campo]: e.target.value || null })} className="rounded-lg border border-borda bg-white px-2 py-1 disabled:bg-fundo">
        <option value="">—</option>{equipe.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
      </select>
    </div>
  );
  const gerar = async () => {
    try { await store.rpc('consultoria_gerar_codigo', { p_cliente: c.id }); feito('Código gerado. Envie ao Administrador do cliente.'); } catch (e) { erro(textoErro(e)); }
  };
  const encerrar = async () => {
    if (!confirm(c.vinculo_status === 'ativo' ? 'Encerrar o acesso? O cliente deixa de ver o diagnóstico no Gestor dele.' : 'Cancelar o código?')) return;
    try { await store.rpc('consultoria_encerrar_vinculo', { p_cliente: c.id }); } catch (e) { erro(textoErro(e)); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Cartao>
        <h3 className="mb-2 font-semibold">Dados do cliente</h3>
        {linha('CNPJ', 'cnpj')}{linha('Segmento', 'segmento')}{linha('Colaboradores', 'colaboradores', 'number')}
        {linha('Contato', 'contato_nome')}{linha('E-mail', 'contato_email')}{linha('Telefone', 'contato_telefone')}{linha('Início', 'inicio', 'date')}
        <div className="grid grid-cols-[10rem_1fr] items-center gap-2 border-t border-borda py-1.5 text-sm">
          <span className="text-texto-sec">Situação</span>
          <select disabled={!editavel} value={c.status} onChange={(e) => mudar({ status: e.target.value as ConsultoriaCliente['status'] })} className="rounded-lg border border-borda bg-white px-2 py-1 disabled:bg-fundo">
            {Object.entries(STATUS_CLIENTE).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
          </select>
        </div>
        {sel('Consultor responsável', 'consultor_id')}{sel('Consultor de apoio', 'apoio_id')}
      </Cartao>
      <Cartao>
        <h3 className="mb-1 font-semibold">Vínculo com o Gestor do cliente</h3>
        <p className="mb-3 text-sm text-texto-sec">Com o vínculo, o cliente acompanha no Gestor dele o diagnóstico completo, os achados e as expectativas. As anotações internas nunca aparecem para ele. O Administrador do cliente aprova e pode encerrar quando quiser.</p>
        {c.vinculo_status === 'ativo' && (
          <div className="rounded-lg bg-green-50 p-3 text-sm">
            <p className="font-medium text-green-800">Vinculado desde {dataHora(c.vinculo_aprovado_em)}</p>
            <p className="text-green-800">Aprovado por {c.vinculo_aprovado_por ?? '—'} (Administrador do cliente).</p>
          </div>
        )}
        {c.vinculo_status === 'aguardando' && c.vinculo_codigo && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm">
            <p className="mb-1 text-amber-800">Envie este código ao Administrador do cliente. Ele entra em <b>Configurações › Consultoria</b> no Gestor dele e cola o código.</p>
            <p className="flex items-center gap-2 font-mono text-2xl font-semibold tracking-wider text-marinho">{c.vinculo_codigo}
              <button type="button" aria-label="Copiar código" className="rounded p-1 text-texto-sec hover:text-primary" onClick={() => navigator.clipboard?.writeText(c.vinculo_codigo!).then(() => feito('Código copiado.'))}><Copy size={16} /></button>
            </p>
            <p className="text-xs text-amber-800">Vale até {dataHora(c.vinculo_expira)}.</p>
          </div>
        )}
        {c.vinculo_status === 'revogado' && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Acesso encerrado em {fmtData(c.vinculo_revogado_em?.slice(0, 10))}. O histórico da S.I. continua aqui.</p>}
        {editavel && (
          <div className="mt-3 flex flex-wrap gap-2">
            {c.vinculo_status !== 'ativo' && <Botao onClick={gerar}>{c.vinculo_status === 'aguardando' ? 'Gerar novo código' : 'Gerar código de vínculo'}</Botao>}
            {(c.vinculo_status === 'ativo' || c.vinculo_status === 'aguardando') && <Botao variante="secundario" onClick={encerrar}>{c.vinculo_status === 'ativo' ? 'Encerrar acesso' : 'Cancelar código'}</Botao>}
          </div>
        )}
      </Cartao>
    </div>
  );
}

function Notas({ clienteId, editavel }: { clienteId: string; editavel: boolean }) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro } = useAviso();
  const { dados } = useTabela('consultoria_notas', { cliente_id: clienteId });
  const [texto, setTexto] = useState('');
  const lista = [...dados].sort((a, b) => b.criado_em.localeCompare(a.criado_em));
  const adicionar = async () => {
    try { await store.inserir('consultoria_notas', { cliente_id: clienteId, texto: texto.trim().slice(0, 5000) }); setTexto(''); } catch (e) { erro(textoErro(e)); }
  };
  return (
    <div className="max-w-3xl space-y-3">
      <p className="flex items-center gap-2 rounded-lg bg-lavanda px-3 py-2 text-sm"><Lock size={15} className="text-primary" />Só a equipe da S.I. vê estas anotações. O cliente nunca vê.</p>
      {editavel && (
        <Cartao>
          <Texto rows={3} maxLength={5000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: o sócio resiste a mudar o preço; combinar com a esposa antes da reunião." />
          <div className="mt-2 text-right"><Botao disabled={!texto.trim()} onClick={adicionar}>Salvar anotação</Botao></div>
        </Cartao>
      )}
      {lista.map((x) => (
        <Cartao key={x.id}>
          <div className="mb-1 flex items-center gap-2 text-xs text-texto-sec">
            <span className="font-medium text-marinho">{n.pessoa(x.autor_id)}</span><span>{dataHora(x.criado_em)}</span>
            {(eu.perfil === 'admin' || x.autor_id === eu.id) && (
              <button type="button" aria-label="Apagar anotação" className="ml-auto rounded p-1 hover:text-red-700"
                onClick={() => confirm('Apagar esta anotação?') && store.remover('consultoria_notas', { id: x.id }).catch((e) => erro(textoErro(e)))}><Trash2 size={14} /></button>
            )}
          </div>
          <p className="whitespace-pre-wrap text-sm">{x.texto}</p>
        </Cartao>
      ))}
      {!lista.length && <p className="text-sm text-texto-sec">Nenhuma anotação ainda.</p>}
    </div>
  );
}
