import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, Check, ClipboardList, Fish, HelpCircle, Trash2, X } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, Campo, CampoLinha, Cartao, Modal, Texto, cx, useAviso } from '@/components/ui';
import { ETAPAS_NC, GRAVIDADE_NC, ORIGEM_NC, STATUS_NC, codigoNc, ncVencida } from '@/domain/naoConformidades';
import { podeCriarNoSetor, podeEditarNc, podeEncerrarNc } from '@/domain/permissions';
import { cincoPorquesVazio, ishikawaVazio } from '@/domain/ferramentas';
import { proximoCodigo } from '@/domain/projetos';
import { hojeISO } from '@/domain/calc';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import { SeloStatus } from '@/pages/documentos/ListaDocumentos';
import type { NaoConformidade, StatusNc } from '@/types/db';
import { anexarFotoNc } from './RegistroRapidoNc';

export function DetalheNc() {
  const { id } = useParams();
  const { eu } = useEu();
  const n = useNomes();
  const navegar = useNavigate();
  const { erro, salvo, feito } = useAviso();
  const { dados: ncs, carregando } = useTabela('nao_conformidades', { id: id! });
  const { dados: ferramentas } = useTabela('ferramentas');
  const { dados: iniciativas } = useTabela('iniciativas');
  const [foto, setFoto] = useState<string | null>(null);
  const [cancelar, setCancelar] = useState(false);
  const [motivo, setMotivo] = useState('');
  const nc = ncs[0];

  useEffect(() => {
    let vivo = true;
    if (nc?.foto_caminho) store.linkAnexo(nc.foto_caminho, 'evidencias').then((u) => vivo && setFoto(u)).catch(() => setFoto(null));
    else setFoto(null);
    return () => { vivo = false; };
  }, [nc?.foto_caminho]);

  if (!nc) return <p className="p-6 text-texto-sec">{carregando ? 'Carregando…' : 'Não conformidade não encontrada.'}</p>;

  const pode = podeEditarNc(eu, nc);
  const encerra = podeEncerrarNc(eu, nc);
  const fechada = nc.status === 'encerrada' || nc.status === 'cancelada';
  const salvar = (patch: Partial<NaoConformidade>) => store.atualizar('nao_conformidades', { id: nc.id }, patch).catch((e) => { throw new Error(textoErro(e)); });
  const mudar = async (status: StatusNc, extra: Partial<NaoConformidade> = {}) => {
    try { await store.atualizar('nao_conformidades', { id: nc.id }, { ...extra, status }); feito(STATUS_NC[status].rotulo); }
    catch (e) { erro(textoErro(e)); }
  };
  const pessoas = n.usuarios.filter((u) => u.ativo).map((u) => ({ valor: u.id, rotulo: u.nome }));
  const analise = ferramentas.find((f) => f.id === nc.ferramenta_id);
  const plano = iniciativas.find((i) => i.id === nc.iniciativa_id);

  async function analisar(tipo: 'cinco_porques' | 'ishikawa') {
    const titulo = `${codigoNc(nc)} · ${nc.descricao}`.slice(0, 200);
    try {
      const f = await store.inserir('ferramentas', {
        tipo, titulo, setor_id: nc.setor_id, responsavel_id: nc.responsavel_id ?? eu.id, descricao: nc.descricao,
        dados: (tipo === 'ishikawa' ? ishikawaVazio(nc.descricao) : cincoPorquesVazio(nc.descricao)) as unknown as Record<string, unknown>,
      });
      await salvar({ ferramenta_id: f.id, ...(nc.status === 'aberta' ? { status: 'em_tratamento' as StatusNc } : {}) });
      navegar(`/kaizen/${f.id}`);
    } catch (e) { erro(textoErro(e)); }
  }

  async function criarPlano() {
    try {
      const codigos = (await store.listar('iniciativas')).map((i) => i.codigo);
      const p = await store.inserir('iniciativas', {
        tipo: 'plano', codigo: proximoCodigo(codigos, 'PA'), nome: `Tratar ${codigoNc(nc)}: ${nc.descricao}`.slice(0, 200),
        objetivo_problema: nc.descricao, setor_id: nc.setor_id, responsavel_id: nc.responsavel_id ?? eu.id, fim: nc.prazo,
        observacoes: `Criado a partir da não conformidade ${codigoNc(nc)}.${nc.causa ? ` Causa: ${nc.causa}` : ''}`.slice(0, 4000),
      });
      await store.inserir('acoes', { iniciativa_id: p.id, o_que: `Eliminar a causa da ${codigoNc(nc)}`, por_que: nc.causa, responsavel_id: p.responsavel_id, fim: nc.prazo, ordem: 0 });
      await salvar({ iniciativa_id: p.id, ...(nc.status === 'aberta' ? { status: 'em_tratamento' as StatusNc } : {}) });
      navegar(`/planos/${p.id}`);
    } catch (e) { erro(textoErro(e)); }
  }

  async function trocarFoto(arquivo?: File) {
    if (!arquivo) return;
    try { await anexarFotoNc(eu.empresa_id, nc.id, arquivo); salvo(); } catch (e) { erro(textoErro(e)); }
  }

  async function excluir() {
    if (!confirm(`Excluir ${codigoNc(nc)}? Isto não pode ser desfeito.`)) return;
    try { await store.remover('nao_conformidades', { id: nc.id }); navegar('/nao-conformidades'); } catch (e) { erro(textoErro(e)); }
  }

  const etapa = ETAPAS_NC.indexOf(nc.status);
  return (
    <>
      <Link to="/nao-conformidades" className="mb-3 inline-flex items-center gap-1 text-sm text-texto-sec hover:text-primary"><ArrowLeft size={15} /> Não conformidades</Link>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-texto-sec">{codigoNc(nc)} · registrada por {n.pessoa(nc.registrado_por)} em {fmtData(nc.criado_em.slice(0, 10))}</p>
          <h1 className="mt-1 text-xl font-semibold">{nc.descricao}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <SeloStatus nome={STATUS_NC[nc.status].rotulo} cor={STATUS_NC[nc.status].cor} />
            <SeloStatus nome={`Gravidade ${GRAVIDADE_NC[nc.gravidade].rotulo.toLowerCase()}`} cor={GRAVIDADE_NC[nc.gravidade].cor} />
            {ncVencida(nc, hojeISO()) && <SeloStatus nome="Prazo vencido" cor="#E03131" />}
          </div>
        </div>
        {eu.perfil === 'admin' && <Botao variante="fantasma" onClick={excluir}><Trash2 size={15} /> Excluir</Botao>}
      </div>

      {nc.status !== 'cancelada' && (
        <ol className="mb-5 grid grid-cols-4 gap-1 text-xs">
          {ETAPAS_NC.map((s, i) => (
            <li key={s} className={cx('rounded-md px-2 py-2 text-center font-medium', i < etapa ? 'bg-lavanda text-primary' : i === etapa ? 'bg-primary text-white' : 'bg-fundo text-texto-sec')}>
              {i < etapa && <Check size={12} className="mr-1 inline" />}{STATUS_NC[s].rotulo}
            </li>
          ))}
        </ol>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <Cartao>
            <h2 className="mb-3 font-semibold">1. Registro</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Descrição"><CampoLinha className="!border-borda" desabilitado={!pode} valor={nc.descricao} salvar={(v) => salvar({ descricao: v.trim() || nc.descricao })} /></Campo>
              <Campo rotulo="Data"><CampoLinha className="!border-borda" tipo="date" desabilitado={!pode} valor={nc.data_ocorrencia} salvar={(v) => salvar({ data_ocorrencia: v })} /></Campo>
              <Campo rotulo="Origem"><CampoLinha className="!border-borda" tipo="select" desabilitado={!pode} valor={nc.origem}
                opcoes={Object.entries(ORIGEM_NC).map(([valor, rotulo]) => ({ valor, rotulo }))} salvar={(v) => salvar({ origem: v as NaoConformidade['origem'] })} /></Campo>
              <Campo rotulo="Gravidade"><CampoLinha className="!border-borda" tipo="select" desabilitado={!pode} valor={nc.gravidade}
                opcoes={Object.entries(GRAVIDADE_NC).map(([valor, g]) => ({ valor, rotulo: g.rotulo }))} salvar={(v) => salvar({ gravidade: v as NaoConformidade['gravidade'] })} /></Campo>
              <Campo rotulo="Setor"><CampoLinha className="!border-borda" tipo="select" desabilitado={!pode} valor={nc.setor_id ?? ''}
                opcoes={[{ valor: '', rotulo: '—' }, ...n.setores.map((s) => ({ valor: s.id, rotulo: s.nome }))]} salvar={(v) => salvar({ setor_id: v || null })} /></Campo>
              <Campo rotulo="Onde"><CampoLinha className="!border-borda" desabilitado={!pode} valor={nc.local} salvar={(v) => salvar({ local: v.trim() || null })} /></Campo>
            </div>
            <Campo rotulo="Contenção (ação imediata)">
              <CampoLinha className="!border-borda" desabilitado={!pode} valor={nc.acao_imediata} placeholder="O que foi feito na hora" salvar={(v) => salvar({ acao_imediata: v.trim() || null })} />
            </Campo>
          </Cartao>

          <Cartao>
            <h2 className="mb-3 font-semibold">2. Tratamento</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo rotulo="Responsável"><CampoLinha className="!border-borda" tipo="select" desabilitado={!pode} valor={nc.responsavel_id ?? ''}
                opcoes={[{ valor: '', rotulo: '—' }, ...pessoas]} salvar={(v) => salvar({ responsavel_id: v || null, ...(v && nc.status === 'aberta' ? { status: 'em_tratamento' as StatusNc } : {}) })} /></Campo>
              <Campo rotulo="Prazo"><CampoLinha className="!border-borda" tipo="date" desabilitado={!pode} valor={nc.prazo} salvar={(v) => salvar({ prazo: v || null })} /></Campo>
              <Campo rotulo="Custo estimado (R$)"><CampoLinha className="!border-borda" tipo="number" desabilitado={!pode} valor={nc.custo}
                salvar={(v) => salvar({ custo: v === '' ? null : Math.max(0, Number(v)) })} /></Campo>
            </div>
            <Campo rotulo="Causa raiz">
              <CampoLinha className="!border-borda" desabilitado={!pode} valor={nc.causa} placeholder="Por que aconteceu?" salvar={(v) => salvar({ causa: v.trim() || null })} />
            </Campo>
            <div className="mt-3 flex flex-wrap gap-2">
              {analise
                ? <Link to={`/kaizen/${analise.id}`} className="inline-flex items-center gap-1 rounded-lg bg-lavanda px-3 py-2 text-sm text-primary hover:underline">
                    {analise.tipo === 'ishikawa' ? <Fish size={15} /> : <HelpCircle size={15} />} Análise: {analise.titulo.slice(0, 40)}</Link>
                : pode && !fechada && <>
                    <Botao variante="secundario" onClick={() => analisar('cinco_porques')}><HelpCircle size={15} /> Analisar com 5 Porquês</Botao>
                    <Botao variante="secundario" onClick={() => analisar('ishikawa')}><Fish size={15} /> Analisar com Ishikawa</Botao>
                  </>}
              {plano
                ? <Link to={`/planos/${plano.id}`} className="inline-flex items-center gap-1 rounded-lg bg-lavanda px-3 py-2 text-sm text-primary hover:underline">
                    <ClipboardList size={15} /> Plano {plano.codigo}</Link>
                : !fechada && podeCriarNoSetor(eu, nc.setor_id) && <Botao variante="secundario" onClick={criarPlano}><ClipboardList size={15} /> Criar plano de ação</Botao>}
            </div>
            {pode && nc.status === 'em_tratamento' && (
              <div className="mt-4 border-t border-borda pt-3 text-right">
                <Botao onClick={() => mudar('verificacao')}>Ações concluídas · verificar eficácia</Botao>
              </div>
            )}
          </Cartao>

          <Cartao className={cx(nc.status !== 'verificacao' && !fechada && 'opacity-70')}>
            <h2 className="mb-3 font-semibold">3. Verificação de eficácia</h2>
            {nc.status === 'cancelada' ? (
              <p className="text-sm">Cancelada em {fmtData(nc.encerrada_em?.slice(0, 10))} por {n.pessoa(nc.encerrada_por)}. Motivo: {nc.motivo_cancelamento}</p>
            ) : (
              <>
                <Campo rotulo="Como foi verificado?">
                  <CampoLinha className="!border-borda" desabilitado={!encerra || fechada} valor={nc.verificacao} placeholder="Ex.: 30 dias sem reincidência"
                    salvar={(v) => salvar({ verificacao: v.trim() || null })} />
                </Campo>
                {nc.status === 'encerrada'
                  ? <p className="mt-2 text-sm">Encerrada em {fmtData(nc.encerrada_em?.slice(0, 10))} por {n.pessoa(nc.encerrada_por)}: ação <b>{nc.eficaz ? 'eficaz' : 'não eficaz'}</b>.</p>
                  : encerra && nc.status === 'verificacao' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Botao onClick={() => mudar('encerrada', { eficaz: true })}><Check size={15} /> Eficaz · encerrar</Botao>
                      <Botao variante="secundario" onClick={() => mudar('em_tratamento', { eficaz: false })}><X size={15} /> Não eficaz · voltar ao tratamento</Botao>
                    </div>
                  )}
              </>
            )}
            {encerra && fechada && <button className="mt-3 text-xs text-primary hover:underline" onClick={() => mudar('em_tratamento')}>Reabrir</button>}
          </Cartao>
        </div>

        <div className="space-y-4">
          <Cartao>
            <h2 className="mb-2 text-sm font-semibold">Evidência</h2>
            {foto ? <a href={foto} target="_blank" rel="noreferrer"><img src={foto} alt="Foto da não conformidade" className="w-full rounded-lg border border-borda object-cover" /></a>
              : <p className="text-sm text-texto-sec">Sem foto.</p>}
            {pode && (
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1 text-sm text-primary hover:underline">
                <Camera size={14} /> {nc.foto_caminho ? 'Trocar foto' : 'Adicionar foto'}
                <input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" hidden onChange={(e) => trocarFoto(e.target.files?.[0])} />
              </label>
            )}
          </Cartao>
          {encerra && !fechada && (
            <Cartao>
              <button className="text-sm text-texto-sec hover:text-red-700" onClick={() => setCancelar(true)}>Cancelar esta NC…</button>
            </Cartao>
          )}
        </div>
      </div>

      <Modal titulo={`Cancelar ${codigoNc(nc)}`} aberto={cancelar} onFechar={() => setCancelar(false)}>
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); await mudar('cancelada', { motivo_cancelamento: motivo.trim() }); setCancelar(false); }}>
          <Campo rotulo="Motivo" obrigatorio><Texto required maxLength={2000} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: registro em duplicidade" /></Campo>
          <div className="flex justify-end gap-2"><Botao type="button" variante="fantasma" onClick={() => setCancelar(false)}>Voltar</Botao><Botao type="submit">Cancelar NC</Botao></div>
        </form>
      </Modal>
    </>
  );
}
