import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Eye, FilePlus2, GitCompare, Paperclip, Pencil, Printer, Send, Undo2, X, XCircle } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Abas, Botao, CampoLinha, Cartao, Entrada, MenuMais, Modal, Selecao, Texto, cx, useAviso } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import {
  STATUS_DOCUMENTO, STATUS_VERSAO, TIPOS_DOCUMENTO, compararTextos, etapaAtual, publicoDoDocumento, rotuloRevisao, situacaoPrazo, situacaoRevisao, versaoEmAndamento,
} from '@/domain/documentos';
import { podeEditarDocumento } from '@/domain/permissions';
import { hojeISO } from '@/domain/calc';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { Documento, DocumentoAprovacao, DocumentoVersao, TipoDocumento } from '@/types/db';
import { SeloStatus } from './ListaDocumentos';

type Aba = 'vigente' | 'revisao' | 'historico' | 'leituras';
const TIPOS_ANEXO = '.pdf,.png,.jpg,.jpeg,.docx,.xlsx,.pptx';
const dataHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

export function DetalheDocumento() {
  const { id = '' } = useParams();
  const { dados, carregando } = useTabela('documentos', { id });
  if (carregando) return <div className="p-8 text-texto-sec">Carregando…</div>;
  if (!dados[0]) return <Cartao><p className="mb-2">Documento não encontrado ou sem acesso.</p><Link to="/documentos" className="text-primary">Voltar aos documentos</Link></Cartao>;
  return <Documento_ key={id} d={dados[0]} />;
}

function Documento_({ d }: { d: Documento }) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro, feito: salvo } = useAviso();
  const [params, setParams] = useSearchParams();
  const { dados: versoes } = useTabela('documento_versoes', { documento_id: d.id });
  const { dados: todasAprov } = useTabela('documento_aprovacoes');
  const { dados: todasLeituras } = useTabela('documento_leituras');
  const podeEditar = podeEditarDocumento(eu, d);
  const vigente = versoes.find((v) => v.id === d.versao_vigente_id);
  const andamento = versaoEmAndamento(versoes);
  const aprovacoes = useMemo(() => todasAprov.filter((a) => versoes.some((v) => v.id === a.versao_id)), [todasAprov, versoes]);
  const aba = (params.get('aba') as Aba) || (vigente ? 'vigente' : 'revisao');
  const setAba = (a: Aba) => setParams({ aba: a }, { replace: true });
  const sit = d.status === 'vigente' ? situacaoRevisao(d.proxima_revisao, hojeISO()) : 'sem_data';

  const mudar = (patch: Partial<Documento>) => store.atualizar('documentos', { id: d.id }, patch).catch((e) => erro(textoErro(e)));
  const rpc = async (fn: string, args: Record<string, unknown>, ok?: string) => {
    try { const r = await store.rpc(fn, args); if (ok) salvo(ok); return r; } catch (e) { erro(textoErro(e)); return undefined; }
  };
  async function novaRevisao() {
    if (await rpc('doc_nova_revisao', { p_documento: d.id }, `${rotuloRevisao(Math.max(...versoes.map((v) => v.numero)) + 1)} aberta.`) !== undefined) setAba('revisao');
  }
  async function obsoleto() {
    if (confirm(`Tornar "${d.codigo}" obsoleto? Ele sai de uso, mas todo o histórico fica guardado.`)) await rpc('doc_tornar_obsoleto', { p_documento: d.id }, 'Documento marcado como obsoleto.');
  }
  async function apagar() {
    if (!confirm(`Apagar "${d.codigo}" e TODAS as versões? Prefira "Tornar obsoleto" para manter o histórico.`)) return;
    try { await store.remover('documentos', { id: d.id }); history.back(); } catch (e) { erro(textoErro(e)); }
  }

  const menu = [
    ...(podeEditar && d.status === 'vigente' ? [{ rotulo: 'Tornar obsoleto', onClick: obsoleto }] : []),
    ...(eu.perfil === 'admin' ? [{ rotulo: 'Apagar documento', onClick: apagar }] : []),
  ];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-start gap-3">
        <Link to="/documentos" className="mt-1 rounded-lg p-1.5 text-texto-sec hover:bg-lavanda" aria-label="Voltar"><ArrowLeft size={18} /></Link>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-xs text-texto-sec">
            <span className="font-mono font-semibold text-marinho">{d.codigo}</span>
            <span>{TIPOS_DOCUMENTO[d.tipo].nome}</span>
            <SeloStatus nome={STATUS_DOCUMENTO[d.status].nome} cor={STATUS_DOCUMENTO[d.status].cor} />
            {vigente && <span>{rotuloRevisao(vigente.numero)} vigente desde {fmtData(vigente.publicado_em?.slice(0, 10))}</span>}
          </p>
          <div className="text-xl font-semibold">
            {podeEditar ? <CampoLinha valor={d.titulo} salvar={(v) => mudar({ titulo: v.trim() || d.titulo })} /> : d.titulo}
          </div>
        </div>
        {podeEditar && d.status === 'vigente' && !andamento && <Botao onClick={novaRevisao}><FilePlus2 size={15} className="mr-1 inline" />Nova revisão</Botao>}
        {menu.length > 0 && <MenuMais itens={menu} />}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-texto-sec">
        <label className="flex items-center gap-2">Tipo
          <Selecao className="!w-auto !py-1" disabled={!podeEditar} value={d.tipo} onChange={(e) => mudar({ tipo: e.target.value as TipoDocumento })}>
            {(Object.keys(TIPOS_DOCUMENTO) as TipoDocumento[]).map((t) => <option key={t} value={t}>{TIPOS_DOCUMENTO[t].nome}</option>)}
          </Selecao>
        </label>
        <label className="flex items-center gap-2">Setor
          <Selecao className="!w-auto !py-1" disabled={!podeEditar} value={d.setor_id ?? ''} onChange={(e) => mudar({ setor_id: e.target.value || null })}>
            <option value="">—</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </Selecao>
        </label>
        <label className="flex items-center gap-2">Responsável
          <Selecao className="!w-auto !py-1" disabled={!podeEditar} value={d.responsavel_id ?? ''} onChange={(e) => mudar({ responsavel_id: e.target.value || null })}>
            <option value="">—</option>{n.usuarios.filter((u) => u.perfil !== 'leitor').map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </Selecao>
        </label>
        <label className="flex items-center gap-2">Revisar a cada
          <Selecao className="!w-auto !py-1" disabled={!podeEditar} value={d.periodicidade_meses} onChange={(e) => mudar({ periodicidade_meses: Number(e.target.value) })}>
            {[...new Set([3, 6, 12, 24, 36, d.periodicidade_meses])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} meses</option>)}
          </Selecao>
        </label>
        {d.proxima_revisao && <span className={cx(sit === 'vencida' && 'font-semibold text-red-700', sit === 'vence_logo' && 'text-amber-700')}>
          Próxima revisão: {fmtData(d.proxima_revisao)}{sit === 'vencida' && ' (vencida)'}
        </span>}
      </div>
      <Propriedades d={d} podeEditar={podeEditar} mudar={mudar} />

      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: 'vigente', rotulo: 'Versão vigente' },
        { id: 'revisao', rotulo: andamento ? <>Revisão em andamento <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-xs text-amber-800">{rotuloRevisao(andamento.numero)}</span></> : 'Revisão' },
        { id: 'historico', rotulo: 'Histórico' },
        { id: 'leituras', rotulo: 'Leituras' },
      ]} />
      <div className="mt-4">
        {aba === 'vigente' && <AbaVigente d={d} v={vigente} aprovacoes={aprovacoes} leituras={todasLeituras} />}
        {aba === 'revisao' && <AbaRevisao d={d} v={andamento} aprovacoes={aprovacoes} podeEditar={podeEditar} novaRevisao={novaRevisao} rpc={rpc} />}
        {aba === 'historico' && <AbaHistorico versoes={versoes} aprovacoes={aprovacoes} />}
        {aba === 'leituras' && <AbaLeituras d={d} v={vigente} leituras={todasLeituras} />}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------
function Folha({ d, v, aprovacoes, children }: { d: Documento; v: DocumentoVersao; aprovacoes: DocumentoAprovacao[]; children?: React.ReactNode }) {
  const n = useNomes();
  const decisores = aprovacoes.filter((a) => a.versao_id === v.id && a.rodada === v.rodada && a.decisao === 'aprovado');
  return (
    <Cartao className="area-impressao mx-auto max-w-4xl p-0">
      <p className="hidden border-b border-borda px-6 py-1 text-center text-[10px] uppercase tracking-wide text-texto-sec print:block">
        Cópia não controlada · impressa em {new Date().toLocaleDateString('pt-BR')} · confira a versão vigente no sistema
      </p>
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-4 border-b border-borda px-6 py-3 text-xs">
        <span className="font-mono text-sm font-semibold text-marinho">{d.codigo}</span>
        <span className="truncate text-center text-sm font-semibold">{d.titulo}</span>
        <span className="text-right text-texto-sec">{rotuloRevisao(v.numero)}{v.publicado_em && <><br />{fmtData(v.publicado_em.slice(0, 10))}</>}</span>
      </div>
      <div className="px-8 py-6"><Markdown texto={v.conteudo} /><Anexo v={v} /></div>
      {decisores.length > 0 && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-borda px-6 py-3 text-xs text-texto-sec">
          <span>Elaborado por <b className="text-marinho">{n.pessoa(v.criado_por)}</b></span>
          {decisores.map((a) => <span key={a.id}>{a.etapa === 'revisao' ? 'Revisado' : 'Aprovado'} por <b className="text-marinho">{n.pessoa(a.aprovador_id)}</b> em {dataHora(a.decidido_em)}</span>)}
        </div>
      )}
      {children}
    </Cartao>
  );
}

function Anexo({ v }: { v: DocumentoVersao }) {
  const { erro } = useAviso();
  if (!v.arquivo_caminho) return null;
  const abrir = async () => {
    try { window.open(await store.linkAnexo(v.arquivo_caminho!), '_blank', 'noopener,noreferrer'); } catch (e) { erro(textoErro(e)); }
  };
  return (
    <button type="button" onClick={abrir} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-borda px-3 py-2 text-sm hover:border-primary hover:text-primary">
      <Paperclip size={15} />{v.arquivo_nome ?? 'Anexo'}
    </button>
  );
}

function AbaVigente({ d, v, aprovacoes, leituras }: { d: Documento; v?: DocumentoVersao; aprovacoes: DocumentoAprovacao[]; leituras: { versao_id: string; usuario_id: string; lido_em: string }[] }) {
  const { eu } = useEu();
  const { erro, feito: salvo } = useAviso();
  if (!v) return <Cartao className="text-center text-sm text-texto-sec">{d.status === 'obsoleto' ? 'Documento obsoleto: não há versão em uso.' : 'Ainda não há versão aprovada. Acompanhe na aba Revisão.'}</Cartao>;
  const minha = leituras.find((l) => l.versao_id === v.id && l.usuario_id === eu.id);
  const confirmar = () => store.inserir('documento_leituras', { versao_id: v.id }).then(() => salvo('Leitura confirmada.')).catch((e) => erro(textoErro(e)));
  const imprimir = () => {
    document.body.classList.add('imprimindo');
    const sair = () => { document.body.classList.remove('imprimindo'); window.removeEventListener('afterprint', sair); };
    window.addEventListener('afterprint', sair);
    window.print();
  };
  return (
    <Folha d={d} v={v} aprovacoes={aprovacoes}>
      <div className="nao-imprimir flex flex-wrap items-center justify-end gap-3 border-t border-borda bg-fundo px-6 py-3 text-sm">
        <Botao variante="secundario" onClick={imprimir}><Printer size={15} className="mr-1 inline" />Imprimir</Botao>
        {d.leitura_obrigatoria && !minha && <span className="mr-auto text-amber-700">Leitura obrigatória</span>}
        {minha
          ? <span className="flex items-center gap-1 text-green-700"><CheckCircle2 size={16} />Você confirmou a leitura em {dataHora(minha.lido_em)}</span>
          : <Botao onClick={confirmar}><Check size={15} className="mr-1 inline" />Li e estou ciente</Botao>}
      </div>
    </Folha>
  );
}

// ---------------------------------------------------------------------
const PASSOS = ['Elaboração', 'Revisão', 'Aprovação', 'Publicado'];

function AbaRevisao({ d, v, aprovacoes, podeEditar, novaRevisao, rpc }: {
  d: Documento; v?: DocumentoVersao; aprovacoes: DocumentoAprovacao[]; podeEditar: boolean; novaRevisao: () => void;
  rpc: (fn: string, args: Record<string, unknown>, ok?: string) => Promise<unknown>;
}) {
  const { eu } = useEu();
  const n = useNomes();
  const [enviar, setEnviar] = useState(false);
  if (!v) return (
    <Cartao className="text-center text-sm text-texto-sec">
      <p className="mb-3">Nenhuma revisão em andamento.</p>
      {podeEditar && d.status === 'vigente' && <Botao onClick={novaRevisao}><FilePlus2 size={15} className="mr-1 inline" />Abrir nova revisão</Botao>}
    </Cartao>
  );
  const { daRodada, etapa, daVez } = etapaAtual(v, aprovacoes);
  const temRevisores = daRodada.some((a) => a.etapa === 'revisao');
  const passo = v.status === 'em_aprovacao' ? (etapa === 'revisao' ? 1 : 2) : 0;
  const minha = daRodada.find((a) => a.aprovador_id === eu.id && daVez(a));
  const devolucao = v.status === 'reprovada'
    ? aprovacoes.filter((a) => a.versao_id === v.id && a.rodada === v.rodada && a.decisao === 'reprovado') : [];
  const editavel = podeEditar && (v.status === 'rascunho' || v.status === 'reprovada');

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Etapas do fluxo">
        {PASSOS.map((p, i) => (i === 1 && !temRevisores && v.status === 'em_aprovacao') ? null : (
          <li key={p} className="flex items-center gap-2">
            {i > 0 && <span className="h-px w-6 bg-borda" />}
            <span className={cx('flex items-center gap-1.5 rounded-full px-3 py-1',
              i < passo && 'bg-green-50 text-green-700', i === passo && 'bg-primary text-white', i > passo && 'bg-fundo text-texto-sec')}>
              {i < passo ? <Check size={13} /> : <span className="text-xs">{i + 1}</span>}{p}
            </span>
          </li>
        ))}
        <span className="ml-auto text-xs text-texto-sec">{rotuloRevisao(v.numero)} · <SeloStatus nome={STATUS_VERSAO[v.status].nome} cor={STATUS_VERSAO[v.status].cor} /></span>
      </ol>

      {devolucao.length > 0 && (
        <Cartao className="border-l-4 border-l-red-500 text-sm">
          <p className="mb-1 font-semibold text-red-700">Devolvida para ajustes</p>
          {devolucao.map((a) => <p key={a.id}><b>{n.pessoa(a.aprovador_id)}</b> ({dataHora(a.decidido_em)}): {a.comentario}</p>)}
        </Cartao>
      )}

      {minha && <Decisao a={minha} rpc={rpc} />}

      {v.status === 'em_aprovacao' && (
        <Cartao>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-semibold">Aprovações</h3>
            {podeEditar && <Botao variante="secundario" onClick={() => confirm('Recolher o envio? A versão volta para rascunho.') && rpc('doc_cancelar_envio', { p_versao: v.id }, 'Envio recolhido.')}>
              <Undo2 size={14} className="mr-1 inline" />Recolher envio</Botao>}
          </div>
          <ListaAprovacoes lista={daRodada} />
        </Cartao>
      )}

      {editavel ? <EditorVersao d={d} v={v} onEnviar={() => setEnviar(true)} /> : <Folha d={d} v={v} aprovacoes={aprovacoes} />}
      {!editavel && !podeEditar && v.status !== 'em_aprovacao' && <p className="text-center text-xs text-texto-sec">Somente o responsável e quem cuida do setor editam este documento.</p>}
      <ModalEnviar aberto={enviar} onFechar={() => setEnviar(false)} onEnviar={async (rev, apr) => {
        if (await rpc('doc_enviar_aprovacao', { p_versao: v.id, p_revisores: rev, p_aprovadores: apr }, 'Enviado para aprovação.') !== undefined) setEnviar(false);
      }} />
    </div>
  );
}

function ListaAprovacoes({ lista }: { lista: DocumentoAprovacao[] }) {
  const n = useNomes();
  const COR = { pendente: 'text-amber-700', aprovado: 'text-green-700', reprovado: 'text-red-700', cancelado: 'text-texto-sec' } as const;
  const NOME = { pendente: 'Pendente', aprovado: 'Aprovou', reprovado: 'Devolveu', cancelado: 'Cancelado' } as const;
  return (
    <ul className="divide-y divide-borda text-sm">
      {lista.sort((a, b) => (a.etapa === b.etapa ? 0 : a.etapa === 'revisao' ? -1 : 1)).map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-2 py-1.5">
          <span className="w-20 text-xs uppercase tracking-wide text-texto-sec">{a.etapa === 'revisao' ? 'Revisão' : 'Aprovação'}</span>
          <span className="font-medium">{n.pessoa(a.aprovador_id)}</span>
          <span className={cx('text-xs font-medium', COR[a.decisao])}>{NOME[a.decisao]}{a.decidido_em && ` · ${dataHora(a.decidido_em)}`}</span>
          {a.comentario && <span className="w-full pl-20 text-xs text-texto-sec">“{a.comentario}”</span>}
        </li>
      ))}
    </ul>
  );
}

function Decisao({ a, rpc }: { a: DocumentoAprovacao; rpc: (fn: string, args: Record<string, unknown>, ok?: string) => Promise<unknown> }) {
  const [comentario, setComentario] = useState('');
  const verbo = a.etapa === 'revisao' ? 'revisão' : 'aprovação';
  return (
    <Cartao className="border-l-4 border-l-roxo">
      <p className="mb-2 font-semibold">Sua {verbo} é necessária</p>
      <Texto rows={2} maxLength={2000} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Comentário (obrigatório para devolver)" />
      <div className="mt-2 flex flex-wrap gap-2">
        <Botao onClick={() => rpc('doc_decidir', { p_aprovacao: a.id, p_aprovar: true, p_comentario: comentario || null }, a.etapa === 'revisao' ? 'Revisão registrada.' : 'Aprovação registrada.')}>
          <CheckCircle2 size={15} className="mr-1 inline" />{a.etapa === 'revisao' ? 'Revisado, pode seguir' : 'Aprovar'}
        </Botao>
        <Botao variante="secundario" disabled={!comentario.trim()} onClick={() => rpc('doc_decidir', { p_aprovacao: a.id, p_aprovar: false, p_comentario: comentario }, 'Devolvido ao autor.')}>
          <XCircle size={15} className="mr-1 inline" />Devolver para ajustes
        </Botao>
      </div>
    </Cartao>
  );
}

function EditorVersao({ d, v, onEnviar }: { d: Documento; v: DocumentoVersao; onEnviar: () => void }) {
  const { eu } = useEu();
  const { erro } = useAviso();
  const [conteudo, setConteudo] = useState(v.conteudo);
  const [resumo, setResumo] = useState(v.resumo_alteracao ?? '');
  const [modo, setModo] = useState<'editar' | 'ver'>('editar');
  const [estado, setEstado] = useState<'salvo' | 'salvando'>('salvo');
  const [enviando, setEnviando] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const ultimo = useRef({ conteudo: v.conteudo, resumo: v.resumo_alteracao ?? '' });

  useEffect(() => {
    if (conteudo === ultimo.current.conteudo && resumo === ultimo.current.resumo) return;
    setEstado('salvando'); clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try { await store.atualizar('documento_versoes', { id: v.id }, { conteudo, resumo_alteracao: resumo || null }); ultimo.current = { conteudo, resumo }; }
      catch (e) { erro(textoErro(e)); }
      setEstado('salvo');
    }, 900);
    return () => clearTimeout(timer.current);
  }, [conteudo, resumo, v.id, erro]);

  async function anexar(arquivo: File | undefined) {
    if (!arquivo) return;
    if (arquivo.size > 20 * 1024 * 1024) return erro('O anexo pode ter até 20 MB.');
    const nome = arquivo.name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-120);
    const caminho = `${eu.empresa_id}/${d.id}/${Date.now()}-${nome}`;
    setEnviando(true);
    try {
      await store.enviarAnexo(caminho, arquivo);
      await store.atualizar('documento_versoes', { id: v.id }, { arquivo_caminho: caminho, arquivo_nome: arquivo.name.slice(0, 200) });
    } catch (e) { erro(textoErro(e)); }
    setEnviando(false);
  }

  return (
    <Cartao className="mx-auto max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg bg-fundo p-0.5 text-sm">
          {(['editar', 'ver'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setModo(m)} className={cx('flex items-center gap-1 rounded-md px-3 py-1', modo === m ? 'bg-white shadow-sm' : 'text-texto-sec')}>
              {m === 'editar' ? <><Pencil size={13} />Escrever</> : <><Eye size={13} />Visualizar</>}
            </button>
          ))}
        </div>
        <span className="text-xs text-texto-sec">{estado === 'salvando' ? 'Salvando…' : 'Rascunho salvo'}</span>
        <Botao className="ml-auto" onClick={onEnviar} disabled={estado === 'salvando'}><Send size={14} className="mr-1 inline" />Enviar para aprovação</Botao>
      </div>
      {modo === 'editar' ? (
        <>
          <Texto rows={18} maxLength={200000} value={conteudo} onChange={(e) => setConteudo(e.target.value)} className="font-mono text-sm leading-relaxed"
            placeholder={'# 1. Objetivo\nDescreva para que serve este documento.\n\n# 2. Responsabilidades\n- **Quem**: o que faz\n\n# 3. Procedimento\n1. Primeiro passo\n2. Segundo passo'} />
          <p className="text-xs text-texto-sec"># título · - lista · 1. lista numerada · **negrito** · *itálico* · | tabela | com | colunas |</p>
        </>
      ) : <div className="min-h-[300px] rounded-lg border border-borda px-6 py-4"><Markdown texto={conteudo} /></div>}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="block text-sm"><span className="mb-1 block font-medium">O que mudou nesta revisão?</span>
          <Entrada maxLength={2000} value={resumo} onChange={(e) => setResumo(e.target.value)} placeholder={v.numero === 0 ? 'Emissão inicial' : 'Ex.: Inclusão da etapa de conferência'} />
        </label>
        <label className={cx('inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-borda px-3 py-2 text-sm hover:border-primary hover:text-primary', enviando && 'opacity-50')}>
          <Paperclip size={15} />{enviando ? 'Enviando…' : v.arquivo_nome ? `Trocar anexo (${v.arquivo_nome.slice(0, 24)})` : 'Anexar arquivo'}
          <input type="file" className="sr-only" accept={TIPOS_ANEXO} disabled={enviando} onChange={(e) => { anexar(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      {v.arquivo_caminho && (
        <div className="flex items-center gap-2"><Anexo v={v} />
          <button type="button" className="mt-4 text-xs text-texto-sec hover:text-red-600" onClick={() => store.atualizar('documento_versoes', { id: v.id }, { arquivo_caminho: null, arquivo_nome: null })}>
            <X size={13} className="inline" /> remover anexo</button>
        </div>
      )}
    </Cartao>
  );
}

function ModalEnviar({ aberto, onFechar, onEnviar }: { aberto: boolean; onFechar: () => void; onEnviar: (rev: string[], apr: string[]) => void }) {
  const { eu } = useEu();
  const n = useNomes();
  const [rev, setRev] = useState<string[]>([]); const [apr, setApr] = useState<string[]>([]);
  const pessoas = n.usuarios.filter((u) => u.ativo && u.perfil !== 'leitor');
  const alternar = (lista: string[], set: (l: string[]) => void, id: string) => set(lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  return (
    <Modal titulo="Enviar para aprovação" aberto={aberto} onFechar={onFechar} largura="max-w-2xl">
      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <fieldset>
          <legend className="mb-1 font-semibold">1. Revisão <span className="font-normal text-texto-sec">(opcional)</span></legend>
          <p className="mb-2 text-xs text-texto-sec">Conferem o conteúdo antes de seguir para aprovação.</p>
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {pessoas.map((u) => <label key={u.id} className="flex items-center gap-2"><input type="checkbox" checked={rev.includes(u.id)} onChange={() => alternar(rev, setRev, u.id)} />{u.nome}</label>)}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 font-semibold">2. Aprovação <span className="font-normal text-texto-sec">(ao menos 1)</span></legend>
          <p className="mb-2 text-xs text-texto-sec">Todos precisam aprovar para a versão entrar em vigor. Quem envia não aprova.</p>
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {pessoas.filter((u) => u.id !== eu.id).map((u) => <label key={u.id} className="flex items-center gap-2"><input type="checkbox" checked={apr.includes(u.id)} onChange={() => alternar(apr, setApr, u.id)} />{u.nome}</label>)}
            {pessoas.filter((u) => u.id !== eu.id).length === 0 && <p className="text-xs italic text-texto-sec">Convide outra pessoa em Configurações › Usuários para aprovar.</p>}
          </div>
        </fieldset>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Botao variante="secundario" onClick={onFechar}>Cancelar</Botao>
        <Botao disabled={!apr.length} onClick={() => onEnviar(rev, apr)}><Send size={14} className="mr-1 inline" />Enviar</Botao>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------
function AbaHistorico({ versoes, aprovacoes }: { versoes: DocumentoVersao[]; aprovacoes: DocumentoAprovacao[] }) {
  const n = useNomes();
  const [ver, setVer] = useState<DocumentoVersao | null>(null);
  const [comparar, setComparar] = useState<DocumentoVersao | null>(null);
  const anterior = (v: DocumentoVersao) => versoes.filter((x) => x.numero < v.numero).sort((a, b) => b.numero - a.numero)[0];
  return (
    <Cartao className="overflow-x-auto p-0">
      <table className="w-full min-w-[820px] text-sm">
        <thead className="bg-fundo text-left text-texto-sec">
          <tr><th className="p-3">Revisão</th><th className="p-3">Situação</th><th className="p-3">O que mudou</th><th className="p-3">Elaborada por</th><th className="p-3">Decisões</th><th className="p-3">Vigência</th><th className="p-3" /></tr>
        </thead>
        <tbody>
          {[...versoes].sort((a, b) => b.numero - a.numero).map((v) => {
            const dec = aprovacoes.filter((a) => a.versao_id === v.id && a.decisao !== 'cancelado' && a.decisao !== 'pendente');
            return (
              <tr key={v.id} className="border-t border-borda align-top">
                <td className="whitespace-nowrap p-3 font-medium">{rotuloRevisao(v.numero)}</td>
                <td className="p-3"><SeloStatus nome={STATUS_VERSAO[v.status].nome} cor={STATUS_VERSAO[v.status].cor} /></td>
                <td className="p-3">{v.resumo_alteracao || (v.numero === 0 ? 'Emissão inicial' : '—')}</td>
                <td className="p-3">{n.pessoa(v.criado_por)}<br /><span className="text-xs text-texto-sec">{dataHora(v.criado_em)}</span></td>
                <td className="p-3 text-xs">{dec.length ? dec.map((a) => (
                  <div key={a.id} className={a.decisao === 'reprovado' ? 'text-red-700' : ''}>{a.decisao === 'aprovado' ? '✓' : '✗'} {n.pessoa(a.aprovador_id)} · {dataHora(a.decidido_em)}{a.comentario && <> — “{a.comentario}”</>}</div>
                )) : '—'}</td>
                <td className="whitespace-nowrap p-3">{v.publicado_em ? fmtData(v.publicado_em.slice(0, 10)) : '—'}</td>
                <td className="whitespace-nowrap p-3">
                  <button type="button" className="text-primary hover:underline" onClick={() => setVer(v)}>Ver</button>
                  {anterior(v) && <button type="button" className="ml-3 text-primary hover:underline" onClick={() => setComparar(v)}><GitCompare size={13} className="mr-1 inline" />Comparar</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Modal titulo={ver ? rotuloRevisao(ver.numero) : ''} aberto={!!ver} onFechar={() => setVer(null)} largura="max-w-3xl">
        {ver && <div className="max-h-[70vh] overflow-y-auto"><Markdown texto={ver.conteudo} /><Anexo v={ver} /></div>}
      </Modal>
      {comparar && anterior(comparar) && <Comparacao antes={anterior(comparar)!} depois={comparar} onFechar={() => setComparar(null)} />}
    </Cartao>
  );
}

function AbaLeituras({ d, v, leituras }: { d: Documento; v?: DocumentoVersao; leituras: { versao_id: string; usuario_id: string; lido_em: string }[] }) {
  const n = useNomes();
  if (!v) return <Cartao className="text-center text-sm text-texto-sec">As confirmações de leitura começam quando houver uma versão vigente.</Cartao>;
  const ativos = publicoDoDocumento(d, n.usuarios, n.setores);
  const lidas = leituras.filter((l) => l.versao_id === v.id);
  const pct = ativos.length ? Math.round((lidas.length / ativos.length) * 100) : 0;
  return (
    <Cartao className="max-w-2xl">
      <p className="mb-1 font-semibold">{lidas.filter((l) => ativos.some((u) => u.id === l.usuario_id)).length} de {ativos.length} pessoas confirmaram a leitura da {rotuloRevisao(v.numero)}</p>
      <p className="mb-2 text-xs text-texto-sec">
        {d.leitura_obrigatoria ? 'Leitura obrigatória' : 'Leitura opcional'} · público: {d.publico_setores?.length ? d.publico_setores.map((s) => n.setor(s)?.nome ?? '—').join(', ') : 'toda a empresa'}
      </p>
      <div className="mb-4 h-2 rounded-full bg-fundo"><div className="h-2 rounded-full bg-green-600" style={{ width: `${pct}%` }} /></div>
      <ul className="divide-y divide-borda text-sm">
        {ativos.map((u) => {
          const l = lidas.find((x) => x.usuario_id === u.id);
          return <li key={u.id} className="flex justify-between py-1.5"><span>{u.nome}</span>
            {l ? <span className="text-green-700">Leu em {dataHora(l.lido_em)}</span> : <span className="text-texto-sec">Pendente</span>}</li>;
        })}
      </ul>
    </Cartao>
  );
}

// ---------------------------------------------------------------------
function Propriedades({ d, podeEditar, mudar }: { d: Documento; podeEditar: boolean; mudar: (p: Partial<Documento>) => Promise<unknown> }) {
  const n = useNomes();
  const [aberto, setAberto] = useState(false);
  const validadeSit = situacaoPrazo(d.validade, hojeISO());
  const publico = d.publico_setores ?? [];
  const alternar = (id: string) => mudar({ publico_setores: publico.includes(id) ? publico.filter((x) => x !== id) : [...publico, id] });
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-texto-sec">
      <label className="flex items-center gap-2">Validade
        <input type="date" disabled={!podeEditar} value={d.validade ?? ''} onChange={(e) => mudar({ validade: e.target.value || null })}
          className="rounded-lg border border-borda bg-white px-2 py-1 text-texto disabled:bg-fundo" />
        {validadeSit === 'vencida' && <span className="font-semibold text-red-700">vencida</span>}
        {validadeSit === 'vence_logo' && <span className="text-amber-700">vence em breve</span>}
      </label>
      <label className="flex min-w-[16rem] flex-1 items-center gap-2">Palavras-chave
        <CampoLinha className="flex-1" valor={d.palavras_chave ?? ''} desabilitado={!podeEditar} placeholder="Ex.: estoque, recebimento, nota fiscal"
          salvar={async (v) => { await mudar({ palavras_chave: v.trim().slice(0, 300) || null }); }} />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" disabled={!podeEditar} checked={!!d.leitura_obrigatoria} onChange={(e) => mudar({ leitura_obrigatoria: e.target.checked })} />
        Leitura obrigatória
      </label>
      <div className="relative">
        <button type="button" disabled={!podeEditar} onClick={() => setAberto(!aberto)} className="rounded-lg border border-borda bg-white px-2 py-1 text-texto hover:border-primary disabled:bg-fundo">
          Público: {publico.length ? `${publico.length} setor${publico.length > 1 ? 'es' : ''}` : 'toda a empresa'} ▾
        </button>
        {aberto && (
          <div className="absolute z-20 mt-1 max-h-64 w-72 overflow-y-auto rounded-lg border border-borda bg-white p-2 shadow-lg">
            <p className="mb-1 text-xs text-texto-sec">Sem setor marcado = toda a empresa. Cada setor inclui os subsetores.</p>
            {n.setores.map((s) => <label key={s.id} className="flex items-center gap-2 py-0.5 text-texto"><input type="checkbox" checked={publico.includes(s.id)} onChange={() => alternar(s.id)} />{s.nome}</label>)}
            {!n.setores.length && <p className="text-xs italic">Cadastre setores em Configurações › Setores.</p>}
            <div className="mt-2 text-right"><Botao variante="secundario" onClick={() => setAberto(false)}>Fechar</Botao></div>
          </div>
        )}
      </div>
    </div>
  );
}

function Comparacao({ antes, depois, onFechar }: { antes: DocumentoVersao; depois: DocumentoVersao; onFechar: () => void }) {
  const linhas = useMemo(() => compararTextos(antes.conteudo, depois.conteudo), [antes, depois]);
  const inc = linhas.filter((l) => l.tipo === 'incluida').length; const rem = linhas.filter((l) => l.tipo === 'removida').length;
  return (
    <Modal titulo={`${rotuloRevisao(antes.numero)} → ${rotuloRevisao(depois.numero)}`} aberto onFechar={onFechar} largura="max-w-4xl">
      <p className="mb-2 text-sm text-texto-sec">
        <span className="text-green-700">+{inc} linha{inc === 1 ? '' : 's'} incluída{inc === 1 ? '' : 's'}</span> · <span className="text-red-700">−{rem} removida{rem === 1 ? '' : 's'}</span>
        {depois.resumo_alteracao && <> · “{depois.resumo_alteracao}”</>}
      </p>
      <div className="max-h-[65vh] overflow-y-auto rounded-lg border border-borda font-mono text-xs leading-relaxed">
        {linhas.map((l, i) => (
          <div key={i} className={cx('whitespace-pre-wrap px-3', l.tipo === 'incluida' && 'bg-green-50 text-green-900', l.tipo === 'removida' && 'bg-red-50 text-red-900 line-through')}>
            <span className="mr-2 select-none text-texto-sec">{l.tipo === 'incluida' ? '+' : l.tipo === 'removida' ? '−' : ' '}</span>{l.texto || ' '}
          </div>
        ))}
        {!inc && !rem && <p className="p-4 text-center font-sans text-texto-sec">O texto das duas revisões é igual (pode ter mudado só o anexo).</p>}
      </div>
    </Modal>
  );
}
