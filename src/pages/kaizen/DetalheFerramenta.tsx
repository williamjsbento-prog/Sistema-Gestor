import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Folder, Loader2, Trash2, Users } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, CampoLinha, Cartao, Modal, Selecao, useAviso } from '@/components/ui';
import { FERRAMENTAS, type DadosCanvasDor, type DadosCincoPorques, type DadosIshikawa, type DadosProcesso, type DadosQuadro } from '@/domain/ferramentas';
import type { DadosReuniao } from '@/domain/reuniao';
import { iniciais } from '@/lib/format';
import type { Presente, Sala } from '@/store/types';
import { podeEditarConteudo, podeEditarFerramenta } from '@/domain/permissions';
import { store } from '@/store';
import type { Ferramenta } from '@/types/db';
import { textoErro } from '@/pages/projetos/dados';
import { ICONE_FERRAMENTA } from './EstudioKaizen';
import { EditorIshikawa } from './EditorIshikawa';
import { EditorCincoPorques } from './EditorCincoPorques';
import { EditorProcesso } from './EditorProcesso';
import { EditorCanvasDor } from './EditorCanvasDor';
import { EditorQuadro } from './EditorQuadro';
import { EditorReuniao } from './EditorReuniao';

type Estado = 'salvo' | 'pendente' | 'salvando' | 'erro';

/** Salva `dados` com atraso (autosave), e de imediato ao sair da tela. */
function useAutosave(id: string) {
  const [estado, setEstado] = useState<Estado>('salvo');
  const pendente = useRef<unknown>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const gravar = useCallback(async () => {
    clearTimeout(timer.current);
    if (pendente.current === null) return;
    const dados = pendente.current; pendente.current = null;
    setEstado('salvando');
    try { await store.atualizar('ferramentas', { id }, { dados: dados as Record<string, unknown> }); setEstado(pendente.current ? 'pendente' : 'salvo'); }
    catch { setEstado('erro'); pendente.current ??= dados; }
  }, [id]);

  const salvar = useCallback((dados: unknown) => {
    pendente.current = dados; setEstado('pendente');
    clearTimeout(timer.current);
    timer.current = setTimeout(gravar, 500);
  }, [gravar]);

  useEffect(() => {
    const antesDeSair = (e: BeforeUnloadEvent) => { if (pendente.current !== null) { void gravar(); e.preventDefault(); } };
    window.addEventListener('beforeunload', antesDeSair);
    return () => { window.removeEventListener('beforeunload', antesDeSair); void gravar(); };
  }, [gravar]);

  const temPendente = useCallback(() => pendente.current !== null, []);
  return { estado, salvar, temPendente };
}

export function DetalheFerramenta() {
  const { id = '' } = useParams();
  const { dados: lista, carregando } = useTabela('ferramentas', { id });
  const f = lista[0];
  if (carregando) return <div className="p-8 text-texto-sec">Carregando…</div>;
  if (!f) return <Cartao><p>Análise não encontrada ou sem acesso.</p><Link to="/kaizen" className="text-primary">Voltar ao Estúdio Kaizen</Link></Cartao>;
  return <Analise key={f.id} f={f} />;
}

const CORES_PESSOA = ['#3B5BDB', '#C2255C', '#2F9E44', '#E8590C', '#7048E8', '#0C8599', '#F59F00'];
const corDe = (id: string) => CORES_PESSOA[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % CORES_PESSOA.length];
export interface Cursor { x: number; y: number; nome: string; cor: string; em: number }
export interface Colaboracao { cursores: Record<string, Cursor>; enviarCursor: (x: number, y: number) => void }

function Analise({ f }: { f: Ferramenta }) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro, feito } = useAviso();
  const { dados: kpis } = useTabela('kpis');
  const { dados: pastas } = useTabela('kaizen_pastas');
  const { estado, salvar: salvarBruto, temPendente } = useAutosave(f.id);
  const dono = podeEditarFerramenta(eu, f);
  const podeEditar = podeEditarConteudo(eu, f);
  const Icone = ICONE_FERRAMENTA[f.tipo];
  const [apagada, setApagada] = useState(false);
  const [compartilhar, setCompartilhar] = useState(false);

  // Conteúdo vindo de outras pessoas na sessão: o editor recomeça com o que chegou.
  const [conteudo, setConteudo] = useState(f.dados);
  const [versao, setVersao] = useState(0);
  const ultimo = useRef(JSON.stringify(f.dados));
  const salvar = useCallback((d: unknown) => { ultimo.current = JSON.stringify(d); salvarBruto(d); }, [salvarBruto]);
  useEffect(() => store.assinarLinha('ferramentas', f.id, (linha) => {
    const j = JSON.stringify(linha.dados);
    if (j === ultimo.current || temPendente()) return;
    ultimo.current = j; setConteudo(linha.dados); setVersao((v) => v + 1);
  }), [f.id, temPendente]);

  // Presença e cursores (só com a sessão aberta).
  const [presentes, setPresentes] = useState<Presente[]>([]);
  const [cursores, setCursores] = useState<Record<string, Cursor>>({});
  const sala = useRef<Sala | null>(null);
  useEffect(() => {
    if (!f.sessao_aberta) { setPresentes([]); return; }
    const s = store.sala(`kaizen:${f.id}`, { id: eu.id, nome: eu.nome, cor: corDe(eu.id) }, setPresentes, (ev, d, de) => {
      if (ev !== 'cursor' || !de || de === eu.id) return;
      setCursores((c) => ({ ...c, [de]: { x: Number(d.x), y: Number(d.y), nome: String(d.nome ?? ''), cor: String(d.cor ?? '#868E96'), em: Date.now() } }));
    });
    sala.current = s;
    return () => { s.sair(); sala.current = null; };
  }, [f.id, f.sessao_aberta, eu.id, eu.nome]);
  const ultimoCursor = useRef(0);
  const colab: Colaboracao = {
    cursores: Object.fromEntries(Object.entries(cursores).filter(([id, c]) => Date.now() - c.em < 10000 && presentes.some((p) => p.id === id))),
    enviarCursor: (x, y) => {
      const agora = Date.now(); if (!sala.current || agora - ultimoCursor.current < 60) return;
      ultimoCursor.current = agora; sala.current.enviar('cursor', { x, y, nome: eu.nome.split(' ')[0], cor: corDe(eu.id) });
    },
  };

  const link = `${window.location.origin}/kaizen/${f.id}`;
  const mudar = (patch: Partial<Ferramenta>) => store.atualizar('ferramentas', { id: f.id }, patch).catch((e) => erro(textoErro(e)));
  async function apagar() {
    if (!confirm(`Apagar a análise "${f.titulo}"? Isso não pode ser desfeito.`)) return;
    try { await store.remover('ferramentas', { id: f.id }); setApagada(true); } catch (e) { erro(textoErro(e)); }
  }
  async function alternarSessao(abrir: boolean) {
    await mudar({ sessao_aberta: abrir });
    if (!abrir) { setCompartilhar(false); feito('Sessão encerrada. Só você (e quem cuida do setor) edita agora.'); }
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(link); feito('Link copiado. Envie para quem vai participar.'); } catch { erro('Não deu para copiar. Selecione o link e copie.'); }
  }
  if (apagada) return <Cartao><p className="mb-2">Análise apagada.</p><Link to="/kaizen" className="text-primary">Voltar ao Estúdio Kaizen</Link></Cartao>;
  const props = { f, salvar, somenteLeitura: !podeEditar };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <Link to="/kaizen" className="mt-1 rounded-lg p-1.5 text-texto-sec hover:bg-lavanda" aria-label="Voltar"><ArrowLeft size={18} /></Link>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-texto-sec"><Icone size={13} />{FERRAMENTAS[f.tipo].nome}</p>
          <div className="text-xl font-semibold">
            {dono ? <CampoLinha valor={f.titulo} salvar={(v) => mudar({ titulo: String(v).trim() || f.titulo })} /> : f.titulo}
          </div>
        </div>
        {presentes.length > 0 && (
          <div className="mt-1 flex -space-x-2" aria-label="Pessoas na sessão">
            {presentes.slice(0, 6).map((p) => (
              <span key={p.id} title={p.id === eu.id ? `${p.nome} (você)` : p.nome}
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-xs font-semibold text-white" style={{ background: p.cor }}>{iniciais(p.nome)}</span>
            ))}
            {presentes.length > 6 && <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-fundo text-xs">+{presentes.length - 6}</span>}
          </div>
        )}
        <SeloSalvamento estado={estado} />
        {(dono || f.sessao_aberta) && (
          <Botao variante={f.sessao_aberta ? 'primario' : 'secundario'} onClick={() => setCompartilhar(true)}>
            <Users size={15} className="mr-1 inline" />{f.sessao_aberta ? 'Sessão aberta' : 'Trabalhar junto'}
          </Botao>
        )}
        {dono && <Botao variante="secundario" onClick={apagar} aria-label="Apagar análise"><Trash2 size={15} /></Botao>}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2 text-texto-sec"><Folder size={14} />Pasta
          <Selecao className="!w-auto !py-1" disabled={!dono} value={f.pasta_id ?? ''} onChange={(e) => mudar({ pasta_id: e.target.value || null })}>
            <option value="">Sem pasta</option>{pastas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </Selecao>
        </label>
        <label className="flex items-center gap-2 text-texto-sec">Setor
          <Selecao className="!w-auto !py-1" disabled={!dono} value={f.setor_id ?? ''} onChange={(e) => mudar({ setor_id: e.target.value || null })}>
            <option value="">Sem setor</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </Selecao>
        </label>
        <label className="flex items-center gap-2 text-texto-sec">KPI afetado
          <Selecao className="!w-auto !py-1" disabled={!dono} value={f.kpi_id ?? ''} onChange={(e) => mudar({ kpi_id: e.target.value || null })}>
            <option value="">—</option>{kpis.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
          </Selecao>
        </label>
        <label className="flex items-center gap-2 text-texto-sec">Responsável
          <Selecao className="!w-auto !py-1" disabled={!dono} value={f.responsavel_id ?? ''} onChange={(e) => mudar({ responsavel_id: e.target.value || null })}>
            <option value="">—</option>{n.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </Selecao>
        </label>
        {f.iniciativa_id && <Link to={`/planos/${f.iniciativa_id}`} className="font-medium text-primary hover:underline">Ver plano de ação gerado →</Link>}
        {!podeEditar && <span className="rounded-full bg-fundo px-2 py-0.5 text-xs text-texto-sec">Somente leitura</span>}
        {podeEditar && !dono && <span className="rounded-full bg-[#D3F9D8] px-2 py-0.5 text-xs text-[#2B8A3E]">Você está editando pela sessão compartilhada</span>}
      </div>

      {f.tipo === 'ishikawa' && <EditorIshikawa key={versao} {...props} inicial={conteudo as unknown as DadosIshikawa} />}
      {f.tipo === 'cinco_porques' && <EditorCincoPorques key={versao} {...props} inicial={conteudo as unknown as DadosCincoPorques} />}
      {f.tipo === 'processo' && <EditorProcesso key={versao} {...props} inicial={conteudo as unknown as DadosProcesso} />}
      {f.tipo === 'canvas_dor' && <EditorCanvasDor key={versao} {...props} inicial={conteudo as unknown as DadosCanvasDor} />}
      {f.tipo === 'quadro' && <EditorQuadro key={versao} {...props} inicial={conteudo as unknown as DadosQuadro} colab={colab} />}
      {f.tipo === 'reuniao' && <EditorReuniao key={versao} {...props} inicial={conteudo as unknown as DadosReuniao} dono={dono} />}

      <Modal titulo="Trabalhar junto" aberto={compartilhar} onFechar={() => setCompartilhar(false)}>
        {f.sessao_aberta ? (
          <div className="space-y-4 text-sm">
            <p>A sessão está <b className="text-[#2B8A3E]">aberta</b>. Envie o link abaixo: quem é da empresa e tem login entra e edita junto, vendo as mudanças na hora.</p>
            <div className="flex gap-2">
              <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link da sessão" className="min-w-0 flex-1 rounded-lg border border-borda bg-fundo px-3 py-2 font-mono text-xs" />
              <Botao onClick={copiar}><Copy size={15} className="mr-1 inline" />Copiar</Botao>
            </div>
            <p className="text-xs text-texto-sec">Pessoas de outras empresas e quem não fez login não conseguem abrir. Leitores só acompanham. Título, pasta e setor continuam só com você.</p>
            {presentes.length > 0 && <p className="text-xs text-texto-sec">Agora na sessão: {presentes.map((p) => p.nome).join(', ')}.</p>}
            {dono && <div className="flex justify-end"><Botao variante="secundario" onClick={() => alternarSessao(false)}>Encerrar sessão</Botao></div>}
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <p>Abra uma sessão para que outras pessoas da empresa editem esta análise com você, ao mesmo tempo. Cada um vê as mudanças dos outros na hora, e no quadro livre aparece o cursor de cada pessoa.</p>
            <p className="text-xs text-texto-sec">Só gente com login na sua empresa entra. Você pode encerrar a sessão quando quiser.</p>
            <div className="flex justify-end gap-2">
              <Botao variante="secundario" onClick={() => setCompartilhar(false)}>Agora não</Botao>
              <Botao onClick={() => alternarSessao(true)}><Users size={15} className="mr-1 inline" />Abrir sessão e gerar link</Botao>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function SeloSalvamento({ estado }: { estado: Estado }) {
  if (estado === 'salvo') return <span className="mt-2 flex items-center gap-1 text-xs text-texto-sec"><Check size={13} />Salvo</span>;
  if (estado === 'erro') return <span className="mt-2 text-xs text-red-600">Não salvou. Tentaremos de novo.</span>;
  return <span className="mt-2 flex items-center gap-1 text-xs text-texto-sec"><Loader2 size={13} className="animate-spin" />Salvando…</span>;
}

export interface PropsEditor<T> { f: Ferramenta; inicial: T; salvar: (d: T) => void; somenteLeitura: boolean }
