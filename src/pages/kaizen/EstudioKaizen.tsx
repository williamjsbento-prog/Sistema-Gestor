import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Fish, Folder, FolderOpen, FolderPlus, HelpCircle, Mic, Pencil, Search, StickyNote, Target, Trash2, Users, Workflow } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela, useFiltroSalvo } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, CabecalhoPagina, Campo, Cartao, Entrada, Modal, Selecao, Texto, cx, useAviso } from '@/components/ui';
import {
  FERRAMENTAS, GRUPOS_FERRAMENTAS, canvasDorVazio, cincoPorquesVazio, ishikawaVazio, processoVazio, quadroVazio, type TipoFerramenta,
} from '@/domain/ferramentas';
import { reuniaoVazia } from '@/domain/reuniao';
import { hojeISO } from '@/domain/calc';
import { podeCriarFerramenta } from '@/domain/permissions';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import type { KaizenPasta } from '@/types/db';
import { textoErro } from '@/pages/projetos/dados';

export const ICONE_FERRAMENTA: Record<TipoFerramenta, typeof Fish> = {
  canvas_dor: Target, ishikawa: Fish, cinco_porques: HelpCircle, processo: Workflow, quadro: StickyNote, reuniao: Mic,
};
export const COR_FERRAMENTA: Record<TipoFerramenta, string> = {
  canvas_dor: '#E8590C', ishikawa: '#3B5BDB', cinco_porques: '#7048E8', processo: '#0C8599', quadro: '#F59F00', reuniao: '#C2255C',
};
const CORES_PASTA = ['#3B5BDB', '#7048E8', '#0C8599', '#2F9E44', '#E8590C', '#C2255C', '#495057'];
const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Conteúdo inicial de cada ferramenta. */
export function dadosIniciais(tipo: TipoFerramenta, titulo: string): Record<string, unknown> {
  const d = tipo === 'ishikawa' ? ishikawaVazio(titulo) : tipo === 'cinco_porques' ? cincoPorquesVazio(titulo)
    : tipo === 'processo' ? processoVazio() : tipo === 'canvas_dor' ? canvasDorVazio(titulo)
    : tipo === 'quadro' ? quadroVazio() : reuniaoVazia(hojeISO(), '');
  return d as unknown as Record<string, unknown>;
}

type NovaAnalise = { tipo: TipoFerramenta; titulo: string; setor_id: string; kpi_id: string; pasta_id: string };

/** Estúdio Kaizen: as ferramentas da qualidade da empresa, organizadas em pastas. */
export function EstudioKaizen() {
  const { eu } = useEu();
  const n = useNomes();
  const navegar = useNavigate();
  const { erro, salvo, feito } = useAviso();
  const { dados: ferramentas } = useTabela('ferramentas');
  const { dados: pastas } = useTabela('kaizen_pastas');
  const { dados: kpis } = useTabela('kpis');
  const [f, setF] = useFiltroSalvo('kaizen', { busca: '', tipo: '', setor: '', pasta: '' });
  const [nova, setNova] = useState<NovaAnalise | null>(null);
  const [pastaForm, setPastaForm] = useState<Partial<KaizenPasta> | null>(null);
  const pode = podeCriarFerramenta(eu);
  const pastaAtual = pastas.find((p) => p.id === f.pasta);
  const podePasta = (p: KaizenPasta) => pode && (p.criado_por === eu.id || eu.perfil === 'admin' || (!!p.setor_id && p.setor_id === eu.setor_id && eu.perfil === 'gestor'));

  const lista = useMemo(() => ferramentas
    .filter((x) => (!f.tipo || x.tipo === f.tipo) && (!f.setor || x.setor_id === f.setor)
      && (!f.pasta || (f.pasta === 'sem' ? !x.pasta_id : x.pasta_id === f.pasta))
      && (!f.busca || normal(x.titulo).includes(normal(f.busca))))
    .sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em)), [ferramentas, f]);
  const contagem = (id: string) => ferramentas.filter((x) => x.pasta_id === id).length;

  const abrirNova = (tipo: TipoFerramenta) => setNova({ tipo, titulo: '', setor_id: pastaAtual?.setor_id ?? eu.setor_id ?? '', kpi_id: '', pasta_id: pastaAtual?.id ?? '' });

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!nova) return;
    try {
      const r = await store.inserir('ferramentas', {
        tipo: nova.tipo, titulo: nova.titulo.trim(), setor_id: nova.setor_id || null, kpi_id: nova.kpi_id || null,
        pasta_id: nova.pasta_id || null, responsavel_id: eu.id, dados: dadosIniciais(nova.tipo, nova.titulo.trim()),
      });
      navegar(`/kaizen/${r.id}`);
    } catch (e2) { erro(textoErro(e2)); }
  }

  async function salvarPasta(e: React.FormEvent) {
    e.preventDefault();
    if (!pastaForm) return;
    const linha = { nome: (pastaForm.nome ?? '').trim(), descricao: pastaForm.descricao?.trim() || null, cor: pastaForm.cor ?? CORES_PASTA[0], setor_id: pastaForm.setor_id || null };
    try {
      if (pastaForm.id) await store.atualizar('kaizen_pastas', { id: pastaForm.id }, linha);
      else { const p = await store.inserir('kaizen_pastas', linha); setF({ ...f, pasta: p.id }); }
      setPastaForm(null); salvo();
    } catch (e2) { erro(textoErro(e2)); }
  }
  async function apagarPasta(p: KaizenPasta) {
    if (!confirm(`Apagar a pasta "${p.nome}"? As ${contagem(p.id)} análise(s) dentro dela continuam no Estúdio, só ficam sem pasta.`)) return;
    try { await store.remover('kaizen_pastas', { id: p.id }); setF({ ...f, pasta: '' }); feito('Pasta apagada.'); } catch (e2) { erro(textoErro(e2)); }
  }

  return (
    <>
      <CabecalhoPagina titulo="Estúdio Kaizen" subtitulo="Entenda a dor, ache a causa, desenhe o processo e combine as ações — tudo organizado em pastas."
        acao={pode && <Botao variante="secundario" onClick={() => setPastaForm({ cor: CORES_PASTA[pastas.length % CORES_PASTA.length], setor_id: eu.setor_id })}><FolderPlus size={15} /> Nova pasta</Botao>} />

      {/* Pastas */}
      <div className="mb-5 flex gap-3 overflow-x-auto pb-1">
        <BotaoPasta ativo={!f.pasta} onClick={() => setF({ ...f, pasta: '' })} cor="#868E96" nome="Todas" qtd={ferramentas.length} />
        {pastas.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => (
          <BotaoPasta key={p.id} ativo={f.pasta === p.id} onClick={() => setF({ ...f, pasta: p.id })} cor={p.cor} nome={p.nome} qtd={contagem(p.id)} setor={n.setor(p.setor_id)?.nome} />
        ))}
        {ferramentas.some((x) => !x.pasta_id) && pastas.length > 0 && (
          <BotaoPasta ativo={f.pasta === 'sem'} onClick={() => setF({ ...f, pasta: 'sem' })} cor="#ADB5BD" nome="Sem pasta" qtd={ferramentas.filter((x) => !x.pasta_id).length} />
        )}
        {!pastas.length && pode && (
          <button onClick={() => setPastaForm({ cor: CORES_PASTA[0], setor_id: eu.setor_id })}
            className="flex min-w-[220px] items-center gap-2 rounded-card border border-dashed border-borda px-4 py-3 text-left text-sm text-texto-sec hover:border-primary hover:text-primary">
            <FolderPlus size={18} /> Crie uma pasta por problema, ex.: “Fragilidade no Atendimento”
          </button>
        )}
      </div>

      {pastaAtual && (
        <Cartao className="mb-5 flex flex-wrap items-center gap-3">
          <FolderOpen size={22} style={{ color: pastaAtual.cor }} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{pastaAtual.nome}</p>
            <p className="text-sm text-texto-sec">{pastaAtual.descricao || 'Tudo sobre este problema fica aqui: a dor, as causas, os desenhos e as reuniões.'}{pastaAtual.setor_id && ` · ${n.setor(pastaAtual.setor_id)?.nome}`}</p>
          </div>
          {podePasta(pastaAtual) && <>
            <Botao variante="secundario" onClick={() => setPastaForm(pastaAtual)} aria-label="Editar pasta"><Pencil size={15} /></Botao>
            <Botao variante="secundario" onClick={() => apagarPasta(pastaAtual)} aria-label="Apagar pasta"><Trash2 size={15} /></Botao>
          </>}
        </Cartao>
      )}

      {/* Ferramentas */}
      <div className="mb-6 grid gap-4 lg:grid-cols-4">
        {GRUPOS_FERRAMENTAS.map((g) => (
          <div key={g.titulo} className={cx(g.tipos.length > 1 && 'lg:col-span-1')}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-texto-sec">{g.titulo}</p>
            <div className="space-y-3">
              {g.tipos.map((t) => {
                const Icone = ICONE_FERRAMENTA[t];
                return (
                  <Cartao key={t} className="flex flex-col !p-4">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="rounded-lg p-1.5 text-white" style={{ background: COR_FERRAMENTA[t] }}><Icone size={16} /></span>
                      <h2 className="text-[15px] font-semibold">{FERRAMENTAS[t].nome}</h2>
                    </div>
                    <p className="text-[13px] leading-snug">{FERRAMENTAS[t].resumo}</p>
                    {pode && <button onClick={() => abrirNova(t)} className="mt-2 self-start text-sm font-medium text-primary hover:underline">
                      {t === 'reuniao' ? 'Nova reunião' : 'Nova análise'}{pastaAtual ? ' nesta pasta' : ''} →</button>}
                  </Cartao>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
          <Entrada className="!w-60 pl-8" placeholder="Buscar análise" value={f.busca} onChange={(e) => setF({ ...f, busca: e.target.value })} />
        </div>
        <Selecao className="!w-auto" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
          <option value="">Todas as ferramentas</option>{(Object.keys(FERRAMENTAS) as TipoFerramenta[]).map((t) => <option key={t} value={t}>{FERRAMENTAS[t].nome}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
      </div>
      <Cartao className="overflow-x-auto p-0">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr><th className="p-3">Análise</th><th className="p-3">Ferramenta</th><th className="p-3">Pasta</th><th className="p-3">Setor</th><th className="p-3">Plano gerado</th><th className="p-3">Atualizada</th></tr>
          </thead>
          <tbody>
            {lista.map((x) => {
              const Icone = ICONE_FERRAMENTA[x.tipo]; const p = pastas.find((y) => y.id === x.pasta_id);
              return (
                <tr key={x.id} className="border-t border-borda hover:bg-fundo">
                  <td className="p-3 font-medium">
                    <Link to={`/kaizen/${x.id}`} className="hover:text-primary">{x.titulo}</Link>
                    {x.sessao_aberta && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[#D3F9D8] px-2 py-0.5 text-[11px] font-medium text-[#2B8A3E]"><Users size={11} />sessão aberta</span>}
                  </td>
                  <td className="p-3"><span className="flex items-center gap-1.5 text-texto-sec"><Icone size={14} style={{ color: COR_FERRAMENTA[x.tipo] }} />{FERRAMENTAS[x.tipo].nome}</span></td>
                  <td className="p-3">{p ? <button onClick={() => setF({ ...f, pasta: p.id })} className="flex items-center gap-1.5 hover:text-primary"><Folder size={14} style={{ color: p.cor }} />{p.nome}</button> : '—'}</td>
                  <td className="p-3">{n.setor(x.setor_id)?.nome ?? '—'}</td>
                  <td className="p-3">{x.iniciativa_id ? <Link to={`/planos/${x.iniciativa_id}`} className="text-primary hover:underline">Abrir plano</Link> : '—'}</td>
                  <td className="p-3 text-texto-sec">{fmtData(x.atualizado_em.slice(0, 10))}</td>
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={6} className="p-8 text-center text-texto-sec">{pastaAtual ? 'Pasta vazia. Comece pelo Canvas da dor para registrar o problema.' : 'Nenhuma análise ainda. Comece por uma das ferramentas acima.'}</td></tr>}
          </tbody>
        </table>
      </Cartao>

      <Modal titulo={nova ? `${nova.tipo === 'reuniao' ? 'Nova reunião' : 'Nova análise'} · ${FERRAMENTAS[nova.tipo].nome}` : ''} aberto={!!nova} onFechar={() => setNova(null)}>
        {nova && (
          <form onSubmit={criar} className="space-y-4">
            <Campo rotulo={nova.tipo === 'processo' ? 'Nome do processo' : nova.tipo === 'reuniao' ? 'Assunto da reunião' : nova.tipo === 'quadro' ? 'Nome do quadro' : 'Qual é o problema?'} obrigatorio>
              <Entrada autoFocus required maxLength={200} value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })}
                placeholder={nova.tipo === 'processo' ? 'Ex.: Atendimento de pedidos' : nova.tipo === 'reuniao' ? 'Ex.: Análise das reclamações de janeiro' : nova.tipo === 'quadro' ? 'Ex.: Brainstorm da jornada do cliente' : 'Ex.: Clientes esperando mais de 30 minutos no atendimento'} />
            </Campo>
            <Campo rotulo="Pasta">
              <Selecao value={nova.pasta_id} onChange={(e) => setNova({ ...nova, pasta_id: e.target.value })}>
                <option value="">Sem pasta</option>{pastas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Selecao>
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Setor">
                <Selecao value={nova.setor_id} onChange={(e) => setNova({ ...nova, setor_id: e.target.value })}>
                  <option value="">Sem setor</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </Selecao>
              </Campo>
              <Campo rotulo="KPI afetado (opcional)">
                <Selecao value={nova.kpi_id} onChange={(e) => setNova({ ...nova, kpi_id: e.target.value })}>
                  <option value="">—</option>{kpis.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
                </Selecao>
              </Campo>
            </div>
            <div className="flex justify-end gap-2"><Botao type="button" variante="secundario" onClick={() => setNova(null)}>Cancelar</Botao><Botao type="submit">Criar e abrir</Botao></div>
          </form>
        )}
      </Modal>

      <Modal titulo={pastaForm?.id ? 'Editar pasta' : 'Nova pasta'} aberto={!!pastaForm} onFechar={() => setPastaForm(null)}>
        {pastaForm && (
          <form onSubmit={salvarPasta} className="space-y-4">
            <Campo rotulo="Nome da pasta" obrigatorio>
              <Entrada autoFocus required maxLength={120} value={pastaForm.nome ?? ''} onChange={(e) => setPastaForm({ ...pastaForm, nome: e.target.value })} placeholder="Ex.: Fragilidade no Atendimento" />
            </Campo>
            <Campo rotulo="Descrição (opcional)">
              <Texto rows={2} maxLength={1000} value={pastaForm.descricao ?? ''} onChange={(e) => setPastaForm({ ...pastaForm, descricao: e.target.value })} placeholder="O que está sendo tratado aqui" />
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Setor">
                <Selecao value={pastaForm.setor_id ?? ''} onChange={(e) => setPastaForm({ ...pastaForm, setor_id: e.target.value || null })}>
                  <option value="">Sem setor</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </Selecao>
              </Campo>
              <Campo rotulo="Cor">
                <div className="flex gap-1.5 pt-1">{CORES_PASTA.map((c) => (
                  <button key={c} type="button" aria-label={`Cor ${c}`} onClick={() => setPastaForm({ ...pastaForm, cor: c })}
                    className={cx('h-7 w-7 rounded-full ring-offset-2', pastaForm.cor === c && 'ring-2 ring-primary')} style={{ background: c }} />))}</div>
              </Campo>
            </div>
            <div className="flex justify-end gap-2"><Botao type="button" variante="secundario" onClick={() => setPastaForm(null)}>Cancelar</Botao><Botao type="submit">Salvar</Botao></div>
          </form>
        )}
      </Modal>
    </>
  );
}

function BotaoPasta({ ativo, onClick, cor, nome, qtd, setor }: { ativo: boolean; onClick: () => void; cor: string; nome: string; qtd: number; setor?: string }) {
  return (
    <button onClick={onClick} className={cx('flex min-w-[170px] max-w-[240px] shrink-0 items-center gap-3 rounded-card border bg-white px-4 py-3 text-left transition',
      ativo ? 'border-primary shadow-sm ring-1 ring-primary' : 'border-borda hover:border-primary/50')}>
      {ativo ? <FolderOpen size={22} style={{ color: cor }} /> : <Folder size={22} style={{ color: cor }} />}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{nome}</span>
        <span className="block truncate text-xs text-texto-sec">{qtd} análise(s){setor ? ` · ${setor}` : ''}</span>
      </span>
    </button>
  );
}
