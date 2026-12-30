import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Flag, Plus, Target, Trash2, ExternalLink } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { Botao, Campo, CampoLinha, Cartao, Entrada, Modal, Selecao, Texto, cx, useAviso } from '@/components/ui';
import { maioresLacunas } from '@/domain/calc';
import { fmtData } from '@/lib/format';
import { urlSegura } from '@/lib/seguranca';
import type { Carreira, CarreiraMeta } from '@/types/db';

type Status = CarreiraMeta['status'];
type TipoMeta = CarreiraMeta['tipo'];
const STATUS: Status[] = ['A fazer', 'Fazendo', 'Feito'];
const TIPOS: TipoMeta[] = ['curso', 'certificação', 'leitura', 'experiência', 'outro'];
const ROTULO_TIPO: Record<TipoMeta, string> = { curso: 'Curso', 'certificação': 'Certificação', leitura: 'Leitura', 'experiência': 'Experiência', outro: 'Outro' };

/** Plano de carreira pessoal. Só a própria pessoa vê (RLS por usuario_id). */
export function MinhaCarreira() {
  const { eu } = useEu();
  const { dados: linhas, carregando } = useTabela('carreira');
  const c = linhas.find((l) => l.usuario_id === eu.id) ?? null;
  if (carregando) return null;
  return c ? <Plano c={c} /> : <TresPerguntas cargo={eu.cargo ?? ''} />;
}

/** Primeira visita: três perguntas criam o ponto de partida. */
function TresPerguntas({ cargo }: { cargo: string }) {
  const { erro } = useAviso();
  const [f, setF] = useState({ cargo_atual: cargo, area_atual: '', cargo_desejado: '', prazo_desejado: '', motivacao: '' });
  const pronto = f.cargo_atual.trim() && f.cargo_desejado.trim();
  const salvar = () => store.inserir('carreira', {
    cargo_atual: f.cargo_atual.trim(), area_atual: f.area_atual.trim() || null, cargo_desejado: f.cargo_desejado.trim(),
    prazo_desejado: f.prazo_desejado || null, motivacao: f.motivacao.trim() || null,
  }).catch((e) => erro(e.message));
  return (
    <Cartao className="mx-auto max-w-xl">
      <p className="text-lg font-semibold">Vamos montar o seu plano de carreira</p>
      <p className="mb-4 text-sm text-texto-sec">Três perguntas rápidas. Você pode mudar tudo depois.</p>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (pronto) salvar(); }}>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">1. Onde você está hoje?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Cargo atual" obrigatorio><Entrada autoFocus value={f.cargo_atual} maxLength={80} onChange={(e) => setF({ ...f, cargo_atual: e.target.value })} placeholder="Ex.: Analista de qualidade" /></Campo>
            <Campo rotulo="Área"><Entrada value={f.area_atual} maxLength={80} onChange={(e) => setF({ ...f, area_atual: e.target.value })} placeholder="Ex.: Qualidade" /></Campo>
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">2. Onde quer chegar?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Cargo desejado" obrigatorio><Entrada value={f.cargo_desejado} maxLength={80} onChange={(e) => setF({ ...f, cargo_desejado: e.target.value })} placeholder="Ex.: Coordenador(a)" /></Campo>
            <Campo rotulo="Até quando"><Entrada type="date" value={f.prazo_desejado} onChange={(e) => setF({ ...f, prazo_desejado: e.target.value })} /></Campo>
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">3. Por que isso é importante para você?</legend>
          <Texto value={f.motivacao} maxLength={1000} onChange={(e) => setF({ ...f, motivacao: e.target.value })} placeholder="O que muda na sua vida quando chegar lá?" />
        </fieldset>
        <div className="flex justify-end"><Botao type="submit" disabled={!pronto}>Começar meu plano</Botao></div>
      </form>
    </Cartao>
  );
}

function Plano({ c }: { c: Carreira }) {
  const { eu } = useEu();
  const { salvo, erro } = useAviso();
  const { dados: marcos } = useTabela('carreira_marcos');
  const { dados: comps } = useTabela('carreira_competencias');
  const { dados: metas } = useTabela('carreira_metas');
  const [novoMarco, setNovoMarco] = useState(false);
  const [novaComp, setNovaComp] = useState('');
  const [novaMeta, setNovaMeta] = useState<Status | null>(null);

  const salvarC = (campo: keyof Carreira) => async (v: string) => { await store.atualizar('carreira', { usuario_id: eu.id }, { [campo]: v.trim() || null }); };
  const ordenados = [...marcos].sort((a, b) => (a.data_prevista ?? '9999').localeCompare(b.data_prevista ?? '9999') || a.ordem - b.ordem);
  const feitos = marcos.filter((m) => m.concluido).length;
  const lacunas = maioresLacunas(comps);
  const falha = (e: Error) => erro(e.message);

  const addComp = () => {
    const nome = novaComp.trim(); if (!nome) return;
    store.inserir('carreira_competencias', { nome, nivel_atual: 2, nivel_desejado: 4 }).then(() => { setNovaComp(''); salvo(); }).catch(falha);
  };
  const mover = (m: CarreiraMeta, d: 1 | -1) => {
    const s = STATUS[STATUS.indexOf(m.status) + d]; if (s) store.atualizar('carreira_metas', { id: m.id }, { status: s }).catch(falha);
  };

  return (
    <div className="space-y-4">
      <Cartao>
        <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
          <div className="rounded-lg bg-fundo p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-texto-sec">Onde estou</p>
            <CampoLinha valor={c.cargo_atual} salvar={salvarC('cargo_atual')} placeholder="Cargo atual" className="text-base font-semibold" />
            <CampoLinha valor={c.area_atual} salvar={salvarC('area_atual')} placeholder="Área" />
          </div>
          <ArrowRight className="mx-auto hidden text-primary md:block" size={28} />
          <div className="rounded-lg bg-lavanda p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-primary">Onde quero chegar</p>
            <CampoLinha valor={c.cargo_desejado} salvar={salvarC('cargo_desejado')} placeholder="Cargo desejado" className="text-base font-semibold" />
            <CampoLinha valor={c.prazo_desejado} tipo="date" salvar={salvarC('prazo_desejado')} />
          </div>
        </div>
        <div className="mt-3">
          <p className="text-xs font-medium text-texto-sec">Por que isso importa</p>
          <CampoLinha valor={c.motivacao} salvar={salvarC('motivacao')} placeholder="Sua motivação" />
        </div>
      </Cartao>

      <Cartao>
        <div className="mb-3 flex items-center justify-between">
          <p className="font-semibold">Trilha de marcos <span className="text-sm font-normal text-texto-sec">{marcos.length ? `· ${feitos} de ${marcos.length} concluídos` : ''}</span></p>
          <Botao variante="secundario" onClick={() => setNovoMarco(true)}><Plus size={16} /> Marco</Botao>
        </div>
        {ordenados.length === 0 ? <p className="text-sm text-texto-sec">Divida o caminho em etapas: uma formação, uma promoção intermediária, um projeto de destaque.</p> : (
          <ol className="relative ml-3 border-l-2 border-borda">
            {ordenados.map((m) => (
              <li key={m.id} className="group relative mb-3 pl-6 last:mb-0">
                <button onClick={() => store.atualizar('carreira_marcos', { id: m.id }, { concluido: !m.concluido }).catch(falha)}
                  aria-label={m.concluido ? 'Marcar como pendente' : 'Marcar como concluído'}
                  className={cx('absolute -left-[13px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 bg-white', m.concluido ? 'border-farol-verde bg-farol-verde text-white' : 'border-primary text-primary')}>
                  {m.concluido ? <Check size={13} /> : <Flag size={11} />}
                </button>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className={cx('text-sm font-medium', m.concluido && 'text-texto-sec line-through')}>{m.titulo}</p>
                    {m.data_prevista && <p className="text-xs text-texto-sec">{fmtData(m.data_prevista)}</p>}
                  </div>
                  <button aria-label="Excluir marco" onClick={() => confirm(`Excluir "${m.titulo}"?`) && store.remover('carreira_marcos', { id: m.id }).catch(falha)}
                    className="text-texto-sec opacity-0 hover:text-farol-vermelho group-hover:opacity-100 focus:opacity-100"><Trash2 size={14} /></button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Cartao>

      <div className="grid gap-4 lg:grid-cols-5">
        <Cartao className="lg:col-span-3">
          <p className="mb-1 font-semibold">Competências</p>
          <p className="mb-3 text-xs text-texto-sec">De 1 (iniciante) a 5 (referência). A barra mostra o nível atual; a marca, onde você quer chegar.</p>
          <ul className="space-y-2.5">
            {comps.map((k) => (
              <li key={k.id} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
                <p className="truncate text-sm">{k.nome}</p>
                <div className="relative order-3 col-span-2 h-2 rounded-full bg-gray-100 sm:order-none sm:col-span-1" aria-hidden>
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(k.nivel_atual / 5) * 100}%` }} />
                  <div className="absolute -top-1 h-4 w-0.5 bg-texto" style={{ left: `calc(${(k.nivel_desejado / 5) * 100}% - 1px)` }} />
                </div>
                <div className="flex items-center gap-1 text-xs text-texto-sec">
                  <select aria-label={`Nível atual em ${k.nome}`} value={k.nivel_atual} className="rounded border border-borda bg-white px-1 py-0.5"
                    onChange={(e) => store.atualizar('carreira_competencias', { id: k.id }, { nivel_atual: Number(e.target.value) }).catch(falha)}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                  </select>
                  →
                  <select aria-label={`Nível desejado em ${k.nome}`} value={k.nivel_desejado} className="rounded border border-borda bg-white px-1 py-0.5"
                    onChange={(e) => store.atualizar('carreira_competencias', { id: k.id }, { nivel_desejado: Number(e.target.value) }).catch(falha)}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                  </select>
                  <button aria-label="Excluir competência" onClick={() => store.remover('carreira_competencias', { id: k.id }).catch(falha)}
                    className="ml-1 opacity-0 hover:text-farol-vermelho group-hover:opacity-100 focus:opacity-100"><Trash2 size={14} /></button>
                </div>
              </li>
            ))}
          </ul>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); addComp(); }}>
            <Entrada value={novaComp} maxLength={60} onChange={(e) => setNovaComp(e.target.value)} placeholder="Nova competência (ex.: Liderança, Excel, Negociação)" />
            <Botao type="submit" variante="secundario" disabled={!novaComp.trim()}><Plus size={16} /></Botao>
          </form>
        </Cartao>

        <Cartao className="lg:col-span-2">
          <p className="mb-1 flex items-center gap-2 font-semibold"><Target size={18} className="text-primary" /> Onde focar primeiro</p>
          <p className="mb-3 text-xs text-texto-sec">As 3 maiores distâncias entre o seu nível e onde quer chegar.</p>
          {lacunas.length === 0 ? <p className="text-sm text-texto-sec">{comps.length ? 'Nenhuma lacuna: você já está no nível que deseja.' : 'Cadastre suas competências para ver aqui as prioridades.'}</p> : (
            <ol className="space-y-2">
              {lacunas.map((k, i) => (
                <li key={k.id} className="flex items-center gap-3 rounded-lg bg-fundo p-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{k.nome}</span>
                  <span className="text-xs text-texto-sec">{k.nivel_atual} → {k.nivel_desejado}</span>
                </li>
              ))}
            </ol>
          )}
        </Cartao>
      </div>

      <div>
        <p className="mb-2 font-semibold">Metas de desenvolvimento</p>
        <div className="grid gap-3 md:grid-cols-3">
          {STATUS.map((s) => {
            const col = metas.filter((m) => m.status === s);
            return (
              <div key={s} className="rounded-card bg-fundo p-3 ring-1 ring-borda">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold">{s} <span className="font-normal text-texto-sec">({col.length})</span></p>
                  <button aria-label={`Nova meta em ${s}`} onClick={() => setNovaMeta(s)} className="rounded p-1 text-texto-sec hover:bg-lavanda hover:text-primary"><Plus size={16} /></button>
                </div>
                <ul className="space-y-2">
                  {col.map((m) => {
                    const link = urlSegura(m.link);
                    return (
                      <li key={m.id} className="group rounded-lg border border-borda bg-white p-2.5">
                        <p className={cx('text-sm font-medium', s === 'Feito' && 'text-texto-sec line-through')}>{m.titulo}</p>
                        <p className="text-xs text-texto-sec">{ROTULO_TIPO[m.tipo]}{m.prazo && ` · até ${fmtData(m.prazo)}`}</p>
                        <div className="mt-1.5 flex items-center gap-1">
                          {link && <a href={link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-primary hover:underline"><ExternalLink size={12} /> Abrir</a>}
                          <span className="flex-1" />
                          <button aria-label="Excluir meta" onClick={() => confirm(`Excluir "${m.titulo}"?`) && store.remover('carreira_metas', { id: m.id }).catch(falha)}
                            className="rounded p-1 text-texto-sec opacity-0 hover:text-farol-vermelho group-hover:opacity-100 focus:opacity-100"><Trash2 size={13} /></button>
                          {s !== 'A fazer' && <button aria-label="Voltar etapa" onClick={() => mover(m, -1)} className="rounded p-1 text-texto-sec hover:bg-lavanda hover:text-primary"><ArrowLeft size={14} /></button>}
                          {s !== 'Feito' && <button aria-label="Avançar etapa" onClick={() => mover(m, 1)} className="rounded p-1 text-texto-sec hover:bg-lavanda hover:text-primary"><ArrowRight size={14} /></button>}
                        </div>
                      </li>
                    );
                  })}
                  {col.length === 0 && <li className="py-3 text-center text-xs text-texto-sec">Vazio</li>}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      {novoMarco && <NovoMarco onFechar={() => setNovoMarco(false)} ordem={marcos.length} />}
      {novaMeta && <NovaMetaCarreira status={novaMeta} onFechar={() => setNovaMeta(null)} />}
    </div>
  );
}

function NovoMarco({ onFechar, ordem }: { onFechar: () => void; ordem: number }) {
  const { salvo, erro } = useAviso();
  const [titulo, setTitulo] = useState(''); const [data, setData] = useState('');
  const salvar = () => titulo.trim() && store.inserir('carreira_marcos', { titulo: titulo.trim(), data_prevista: data || null, ordem })
    .then(() => { salvo(); onFechar(); }).catch((e) => erro(e.message));
  return (
    <Modal titulo="Novo marco" aberto onFechar={onFechar} largura="max-w-md">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <Campo rotulo="O que vai conquistar" obrigatorio><Entrada autoFocus value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Concluir MBA em Gestão" /></Campo>
        <Campo rotulo="Quando"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
        <div className="flex justify-end gap-2 pt-2">
          <Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao>
          <Botao type="submit" disabled={!titulo.trim()}>Adicionar</Botao>
        </div>
      </form>
    </Modal>
  );
}

function NovaMetaCarreira({ status, onFechar }: { status: Status; onFechar: () => void }) {
  const { salvo, erro } = useAviso();
  const [f, setF] = useState({ titulo: '', tipo: 'curso' as TipoMeta, prazo: '', link: '' });
  const linkOk = !f.link.trim() || /^https?:\/\/\S+$/i.test(f.link.trim());
  const salvar = () => {
    if (!f.titulo.trim() || !linkOk) return;
    store.inserir('carreira_metas', { titulo: f.titulo.trim(), tipo: f.tipo, prazo: f.prazo || null, link: f.link.trim() || null, status })
      .then(() => { salvo(); onFechar(); }).catch((e) => erro(e.message));
  };
  return (
    <Modal titulo="Nova meta de desenvolvimento" aberto onFechar={onFechar} largura="max-w-md">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <Campo rotulo="Meta" obrigatorio><Entrada autoFocus value={f.titulo} maxLength={120} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: Certificação Green Belt" /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Tipo"><Selecao value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as TipoMeta })}>{TIPOS.map((t) => <option key={t} value={t}>{ROTULO_TIPO[t]}</option>)}</Selecao></Campo>
          <Campo rotulo="Prazo"><Entrada type="date" value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} /></Campo>
        </div>
        <Campo rotulo="Link" ajuda="opcional"><Entrada value={f.link} maxLength={500} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://…" /></Campo>
        {!linkOk && <p className="text-xs text-farol-vermelho">O link precisa começar com http:// ou https://</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao>
          <Botao type="submit" disabled={!f.titulo.trim() || !linkOk}>Adicionar</Botao>
        </div>
      </form>
    </Modal>
  );
}
