import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, BookOpenCheck, CheckCircle2, Clock, Download, FileText, Inbox, Search } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useFiltroSalvo, useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, CabecalhoPagina, Campo, Cartao, Entrada, Modal, Selecao, cx, useAviso } from '@/components/ui';
import {
  RE_CODIGO_DOC, STATUS_DOCUMENTO, TIPOS_DOCUMENTO, etapaAtual, leiturasPendentes, listaMestraCsv, proximoCodigoDocumento, rotuloRevisao, situacaoPrazo, situacaoRevisao, versaoEmAndamento,
} from '@/domain/documentos';
import { podeCriarDocumento } from '@/domain/permissions';
import { setorEDescendentes } from '@/domain/setores';
import { hojeISO } from '@/domain/calc';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { TipoDocumento } from '@/types/db';

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function ListaDocumentos() {
  const { eu } = useEu();
  const n = useNomes();
  const { dados: docs } = useTabela('documentos');
  const { dados: versoes } = useTabela('documento_versoes');
  const { dados: aprovacoes } = useTabela('documento_aprovacoes');
  const { dados: leituras } = useTabela('documento_leituras');
  const [f, setF] = useFiltroSalvo('documentos', { busca: '', tipo: '', setor: '', status: '' });
  const [novo, setNovo] = useState(false);
  const hoje = hojeISO();

  const minhas = useMemo(() => aprovacoes.filter((a) => {
    if (a.aprovador_id !== eu.id) return false;
    const v = versoes.find((x) => x.id === a.versao_id);
    return !!v && etapaAtual(v, aprovacoes).daVez(a);
  }), [aprovacoes, versoes, eu.id]);

  const linhas = useMemo(() => {
    const setores = f.setor ? setorEDescendentes(n.setores, f.setor) : null;
    return docs
      .filter((d) => (!f.tipo || d.tipo === f.tipo) && (!f.status || d.status === f.status) && (!setores || (d.setor_id && setores.includes(d.setor_id)))
        && (!f.busca || normal(`${d.codigo} ${d.titulo} ${d.palavras_chave ?? ''}`).includes(normal(f.busca))))
      .map((d) => {
        const dele = versoes.filter((v) => v.documento_id === d.id);
        return { d, vigente: dele.find((v) => v.id === d.versao_vigente_id), andamento: versaoEmAndamento(dele) };
      })
      .sort((a, b) => a.d.codigo.localeCompare(b.d.codigo, 'pt-BR', { numeric: true }));
  }, [docs, versoes, f, n.setores]);

  const vigentes = docs.filter((d) => d.status === 'vigente');
  const emAprovacao = versoes.filter((v) => v.status === 'em_aprovacao').length;
  const vencidas = vigentes.filter((d) => situacaoRevisao(d.proxima_revisao, hoje) === 'vencida').length;
  const paraLer = useMemo(() => leiturasPendentes(eu, docs, leituras, n.usuarios, n.setores), [eu, docs, leituras, n.usuarios, n.setores]);
  const validades = docs.filter((d) => d.status !== 'obsoleto' && ['vencida', 'vence_logo'].includes(situacaoPrazo(d.validade, hoje)))
    .sort((a, b) => (a.validade ?? '').localeCompare(b.validade ?? ''));

  function exportar() {
    const csv = listaMestraCsv(
      ['Código', 'Título', 'Tipo', 'Setor', 'Responsável', 'Revisão vigente', 'Vigente desde', 'Situação', 'Próxima revisão', 'Validade', 'Leitura obrigatória', 'Palavras-chave'],
      linhas.map(({ d, vigente }) => [d.codigo, d.titulo, TIPOS_DOCUMENTO[d.tipo].nome, n.setor(d.setor_id)?.nome ?? '', n.pessoa(d.responsavel_id).replace('—', ''),
        vigente ? rotuloRevisao(vigente.numero) : '', vigente?.publicado_em ? fmtData(vigente.publicado_em.slice(0, 10)) : '', STATUS_DOCUMENTO[d.status].nome,
        d.proxima_revisao ? fmtData(d.proxima_revisao) : '', d.validade ? fmtData(d.validade) : '', d.leitura_obrigatoria ? 'Sim' : 'Não', d.palavras_chave ?? '']),
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `lista-mestra-documentos-${hoje}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <CabecalhoPagina titulo="Documentos" subtitulo="Versões, revisões e aprovações com fluxo padronizado e rastreável."
        acao={<div className="flex gap-2">
          <Botao variante="secundario" onClick={exportar} disabled={!linhas.length}><Download size={15} className="mr-1 inline" />Lista mestra</Botao>
          {podeCriarDocumento(eu) && <Botao onClick={() => setNovo(true)}>Novo documento</Botao>}
        </div>} />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador icone={<CheckCircle2 size={18} />} cor="#2F9E44" valor={vigentes.length} rotulo="Vigentes" />
        <Indicador icone={<Clock size={18} />} cor="#E67700" valor={emAprovacao} rotulo="Em aprovação" />
        <Indicador icone={<AlertTriangle size={18} />} cor="#C92A2A" valor={vencidas} rotulo="Revisão vencida" />
        <Indicador icone={<Inbox size={18} />} cor="#7048E8" valor={minhas.length} rotulo="Aguardando você" />
      </div>

      {paraLer.length > 0 && (
        <Cartao className="mb-5 border-l-4 border-l-amber-500">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><BookOpenCheck size={18} className="text-amber-600" />Leitura obrigatória pendente ({paraLer.length})</h2>
          <ul className="divide-y divide-borda text-sm">
            {paraLer.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="font-mono text-xs text-texto-sec">{d.codigo}</span><span className="font-medium">{d.titulo}</span>
                <Link to={`/documentos/${d.id}`} className="ml-auto font-medium text-primary hover:underline">Ler e confirmar →</Link>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      {validades.length > 0 && (
        <Cartao className="mb-5 border-l-4 border-l-red-600">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><AlertTriangle size={18} className="text-red-600" />Validades para renovar</h2>
          <ul className="divide-y divide-borda text-sm">
            {validades.map((d) => {
              const venc = situacaoPrazo(d.validade, hoje) === 'vencida';
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="font-mono text-xs text-texto-sec">{d.codigo}</span><span className="font-medium">{d.titulo}</span>
                  <span className={venc ? 'font-semibold text-red-700' : 'text-amber-700'}>{venc ? 'venceu em' : 'vence em'} {fmtData(d.validade)}</span>
                  <span className="text-texto-sec">· {n.pessoa(d.responsavel_id)}</span>
                  <Link to={`/documentos/${d.id}`} className="ml-auto font-medium text-primary hover:underline">Abrir →</Link>
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}

      {minhas.length > 0 && (
        <Cartao className="mb-5 border-l-4 border-l-roxo">
          <h2 className="mb-2 font-semibold">Aguardando sua decisão</h2>
          <ul className="divide-y divide-borda text-sm">
            {minhas.map((a) => {
              const v = versoes.find((x) => x.id === a.versao_id)!; const d = docs.find((x) => x.id === v.documento_id);
              return d && (
                <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="font-mono text-xs text-texto-sec">{d.codigo}</span>
                  <span className="font-medium">{d.titulo}</span>
                  <span className="text-texto-sec">· {rotuloRevisao(v.numero)} · {a.etapa === 'revisao' ? 'revisar' : 'aprovar'}</span>
                  <Link to={`/documentos/${d.id}?aba=revisao`} className="ml-auto font-medium text-primary hover:underline">Abrir e decidir →</Link>
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
          <Entrada className="!w-80 pl-8" placeholder="Buscar por código, título ou palavra-chave" value={f.busca} onChange={(e) => setF({ ...f, busca: e.target.value })} />
        </div>
        <Selecao className="!w-auto" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
          <option value="">Todos os tipos</option>{(Object.keys(TIPOS_DOCUMENTO) as TipoDocumento[]).map((t) => <option key={t} value={t}>{TIPOS_DOCUMENTO[t].nome}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="">Todas as situações</option>{Object.entries(STATUS_DOCUMENTO).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
        </Selecao>
      </div>

      <Cartao className="overflow-x-auto p-0">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr><th className="p-3">Código</th><th className="p-3">Título</th><th className="p-3">Tipo</th><th className="p-3">Setor</th><th className="p-3">Responsável</th>
              <th className="p-3">Revisão</th><th className="p-3">Situação</th><th className="p-3">Próxima revisão</th></tr>
          </thead>
          <tbody>
            {linhas.map(({ d, vigente, andamento }) => {
              const sit = d.status === 'vigente' ? situacaoRevisao(d.proxima_revisao, hoje) : 'sem_data';
              return (
                <tr key={d.id} className="border-t border-borda hover:bg-fundo">
                  <td className="whitespace-nowrap p-3 font-mono text-xs">{d.codigo}</td>
                  <td className="p-3 font-medium"><Link to={`/documentos/${d.id}`} className="hover:text-primary">{d.titulo}</Link></td>
                  <td className="p-3 text-texto-sec">{TIPOS_DOCUMENTO[d.tipo].nome}</td>
                  <td className="p-3">{n.setor(d.setor_id)?.nome ?? '—'}</td>
                  <td className="p-3">{n.pessoa(d.responsavel_id)}</td>
                  <td className="whitespace-nowrap p-3">{vigente ? rotuloRevisao(vigente.numero) : '—'}</td>
                  <td className="p-3">
                    <SeloStatus nome={STATUS_DOCUMENTO[d.status].nome} cor={STATUS_DOCUMENTO[d.status].cor} />
                    {andamento && d.status !== 'obsoleto' && (
                      <span className="ml-1 whitespace-nowrap text-xs text-amber-700">{andamento.status === 'em_aprovacao' ? '· em aprovação' : andamento.status === 'reprovada' ? '· devolvida' : d.status === 'vigente' ? '· em revisão' : ''}</span>
                    )}
                  </td>
                  <td className={cx('whitespace-nowrap p-3', sit === 'vencida' && 'font-semibold text-red-700', sit === 'vence_logo' && 'text-amber-700')}>
                    {d.proxima_revisao ? fmtData(d.proxima_revisao) : '—'}{sit === 'vencida' && ' · vencida'}
                  </td>
                </tr>
              );
            })}
            {!linhas.length && (
              <tr><td colSpan={8} className="p-10 text-center text-texto-sec">
                <FileText className="mx-auto mb-2 text-borda" size={32} />
                {docs.length ? 'Nenhum documento com esses filtros.' : 'Nenhum documento ainda. Cadastre o primeiro procedimento, política ou instrução.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </Cartao>

      <NovoDocumento aberto={novo} onFechar={() => setNovo(false)} codigos={docs.map((d) => d.codigo)} />
    </>
  );
}

const Indicador = ({ icone, cor, valor, rotulo }: { icone: React.ReactNode; cor: string; valor: number; rotulo: string }) => (
  <Cartao className="flex items-center gap-3">
    <span className="rounded-lg p-2" style={{ background: cor + '1A', color: cor }}>{icone}</span>
    <div><p className="text-2xl font-semibold tabular-nums leading-none">{valor}</p><p className="mt-1 text-xs text-texto-sec">{rotulo}</p></div>
  </Cartao>
);
export const SeloStatus = ({ nome, cor }: { nome: string; cor: string }) => (
  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: cor + '1A', color: cor }}>
    <span className="h-1.5 w-1.5 rounded-full" style={{ background: cor }} />{nome}
  </span>
);

function NovoDocumento({ aberto, onFechar, codigos }: { aberto: boolean; onFechar: () => void; codigos: string[] }) {
  const { eu } = useEu();
  const n = useNomes();
  const navegar = useNavigate();
  const { erro } = useAviso();
  const [tipo, setTipo] = useState<TipoDocumento>('procedimento');
  const [codigo, setCodigo] = useState(''); const [titulo, setTitulo] = useState('');
  const [setor, setSetor] = useState(eu.setor_id ?? ''); const [resp, setResp] = useState(eu.id); const [period, setPeriod] = useState(12);
  const sugestao = proximoCodigoDocumento(codigos, tipo);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    const c = (codigo || sugestao).trim().toUpperCase();
    if (!RE_CODIGO_DOC.test(c)) return erro('Código inválido: use letras, números, ponto, hífen ou barra (até 30).');
    try {
      const d = await store.inserir('documentos', { codigo: c, titulo: titulo.trim(), tipo, setor_id: setor || null, responsavel_id: resp || null, periodicidade_meses: period });
      onFechar(); navegar(`/documentos/${d.id}?aba=revisao`);
    } catch (e2) {
      const m = textoErro(e2);
      erro(/duplicate|unique|já existe/i.test(m) ? 'Já existe um documento com este código.' : m);
    }
  }
  return (
    <Modal titulo="Novo documento" aberto={aberto} onFechar={onFechar}>
      <form onSubmit={criar} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Tipo" obrigatorio>
            <Selecao value={tipo} onChange={(e) => setTipo(e.target.value as TipoDocumento)}>
              {(Object.keys(TIPOS_DOCUMENTO) as TipoDocumento[]).map((t) => <option key={t} value={t}>{TIPOS_DOCUMENTO[t].nome}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Código" ajuda="Deixe em branco para usar o próximo da sequência.">
            <Entrada value={codigo} maxLength={30} placeholder={sugestao} onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
          </Campo>
        </div>
        <Campo rotulo="Título" obrigatorio><Entrada required autoFocus maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Recebimento de mercadorias" /></Campo>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Setor">
            <Selecao value={setor} onChange={(e) => setSetor(e.target.value)}><option value="">—</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Selecao>
          </Campo>
          <Campo rotulo="Responsável">
            <Selecao value={resp} onChange={(e) => setResp(e.target.value)}>{n.usuarios.filter((u) => u.ativo && u.perfil !== 'leitor').map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao>
          </Campo>
          <Campo rotulo="Revisar a cada">
            <Selecao value={period} onChange={(e) => setPeriod(Number(e.target.value))}>{[3, 6, 12, 24, 36].map((m) => <option key={m} value={m}>{m} meses</option>)}</Selecao>
          </Campo>
        </div>
        <div className="flex justify-end gap-2 pt-1"><Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao type="submit">Criar e escrever</Botao></div>
      </form>
    </Modal>
  );
}
