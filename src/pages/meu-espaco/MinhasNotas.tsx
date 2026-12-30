import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Pin, Plus, Search, StickyNote, Trash2, X } from 'lucide-react';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { Botao, Campo, Entrada, Modal, Selecao, TelaVazia, cx, useAviso } from '@/components/ui';
import { CORES_NOTA } from '@/domain/padroes';
import { filtrarNotas } from '@/domain/meuEspaco';
import type { ChecklistItem, Nota } from '@/types/db';

const NOMES_COR: Record<string, string> = { amarelo: 'Amarelo', azul: 'Azul', roxo: 'Roxo', verde: 'Verde', rosa: 'Rosa', cinza: 'Cinza' };

/** Post-its pessoais. Só a própria pessoa vê (RLS por usuario_id). */
export function MinhasNotas() {
  const { dados: notas } = useTabela('notas');
  const { dados: inis } = useTabela('iniciativas');
  const { erro } = useAviso();
  const [busca, setBusca] = useState('');
  const [etiqueta, setEtiqueta] = useState('');
  const [editando, setEditando] = useState<Nota | 'nova' | null>(null);
  const [aberturas, setAberturas] = useState(0);
  const abrir = (n: Nota | 'nova') => { setAberturas((x) => x + 1); setEditando(n); };

  const etiquetas = useMemo(() => [...new Set(notas.map((n) => n.etiqueta).filter(Boolean) as string[])].sort(), [notas]);
  const lista = filtrarNotas(notas, busca, etiqueta);
  const ini = (id: string | null) => inis.find((i) => i.id === id);

  const alternar = (n: Nota, i: number) => {
    const checklist = n.checklist.map((c, j) => (j === i ? { ...c, feito: !c.feito } : c));
    store.atualizar('notas', { id: n.id }, { checklist }).catch((e) => erro(e.message));
  };
  const fixar = (n: Nota) => store.atualizar('notas', { id: n.id }, { fixada: !n.fixada }).catch((e) => erro(e.message));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-sec" />
          <Entrada value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nas notas" className="pl-9" />
        </div>
        {etiquetas.length > 0 && (
          <Selecao value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} className="w-auto">
            <option value="">Todas as etiquetas</option>
            {etiquetas.map((t) => <option key={t} value={t}>{t}</option>)}
          </Selecao>
        )}
        <Botao onClick={() => abrir('nova')}><Plus size={16} /> Nota</Botao>
      </div>

      {notas.length === 0 ? (
        <TelaVazia icone={<StickyNote size={28} />} titulo="Nenhuma nota ainda" texto="Anote ideias, lembretes e listas. Você pode ligar uma nota a um plano ou projeto."
          acao={<Botao onClick={() => abrir('nova')}><Plus size={16} /> Primeira nota</Botao>} />
      ) : lista.length === 0 ? (
        <p className="py-8 text-center text-sm text-texto-sec">Nenhuma nota encontrada.</p>
      ) : (
        <div className="columns-1 gap-3 sm:columns-2 lg:columns-3 xl:columns-4">
          {lista.map((n) => {
            const o = ini(n.iniciativa_id);
            const feitos = n.checklist.filter((c) => c.feito).length;
            return (
              <div key={n.id} className="group mb-3 break-inside-avoid rounded-card p-3.5 shadow-sm ring-1 ring-black/5" style={{ background: CORES_NOTA[n.cor] ?? CORES_NOTA.amarelo }}>
                <div className="flex items-start gap-2">
                  <button onClick={() => abrir(n)} className="min-w-0 flex-1 text-left">
                    {n.titulo && <p className="font-semibold">{n.titulo}</p>}
                    {n.texto && <p className="mt-0.5 line-clamp-6 whitespace-pre-wrap text-sm text-texto/90">{n.texto}</p>}
                    {!n.titulo && !n.texto && !n.checklist.length && <p className="text-sm text-texto-sec">Nota vazia</p>}
                  </button>
                  <button onClick={() => fixar(n)} aria-label={n.fixada ? 'Desafixar' : 'Fixar no topo'} title={n.fixada ? 'Desafixar' : 'Fixar no topo'}
                    className={cx('shrink-0', n.fixada ? 'text-primary' : 'text-texto-sec opacity-0 group-hover:opacity-100 focus:opacity-100')}>
                    <Pin size={16} className={n.fixada ? 'fill-current' : ''} />
                  </button>
                </div>
                {n.checklist.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {n.checklist.map((c, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <button onClick={() => alternar(n, i)} aria-label={c.feito ? 'Desmarcar' : 'Marcar como feito'}
                          className={cx('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-texto/30 bg-white/60', c.feito && 'border-primary bg-primary text-white')}>
                          {c.feito && <Check size={11} />}
                        </button>
                        <span className={cx(c.feito && 'text-texto-sec line-through')}>{c.texto}</span>
                      </li>
                    ))}
                    <li className="text-xs text-texto-sec">{feitos} de {n.checklist.length} feitos</li>
                  </ul>
                )}
                {(n.etiqueta || o) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {n.etiqueta && <span className="rounded-full bg-white/70 px-2 py-0.5 text-xs">{n.etiqueta}</span>}
                    {o && <Link to={`/${o.tipo === 'plano' ? 'planos' : 'projetos'}/${o.id}`} className="truncate rounded-full bg-white/70 px-2 py-0.5 text-xs text-primary hover:underline">{o.codigo} · {o.nome}</Link>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Montado a cada abertura: o formulário nasce limpo (ou com a nota escolhida), sem herdar a anterior. */}
      {editando && <EditorNota key={aberturas} nota={editando} onFechar={() => setEditando(null)} etiquetas={etiquetas} />}
    </div>
  );
}

function EditorNota({ nota, onFechar, etiquetas }: { nota: Nota | 'nova'; onFechar: () => void; etiquetas: string[] }) {
  const { dados: inis } = useTabela('iniciativas');
  const { salvo, erro } = useAviso();
  const base = nota === 'nova' ? null : nota;
  const [f, setF] = useState(() => base
    ? { titulo: base.titulo, texto: base.texto, cor: base.cor, etiqueta: base.etiqueta ?? '', iniciativa_id: base.iniciativa_id ?? '', fixada: base.fixada, checklist: base.checklist }
    : { titulo: '', texto: '', cor: 'amarelo', etiqueta: '', iniciativa_id: '', fixada: false, checklist: [] as ChecklistItem[] });
  const [item, setItem] = useState('');

  const addItem = () => { if (item.trim()) { setF({ ...f, checklist: [...f.checklist, { texto: item.trim().slice(0, 200), feito: false }] }); setItem(''); } };
  const salvar = async () => {
    const checklist = item.trim() ? [...f.checklist, { texto: item.trim(), feito: false }] : f.checklist;
    const dados = { titulo: f.titulo.trim(), texto: f.texto, cor: f.cor, etiqueta: f.etiqueta.trim() || null, iniciativa_id: f.iniciativa_id || null, fixada: f.fixada, checklist };
    try {
      if (base) await store.atualizar('notas', { id: base.id }, dados);
      else await store.inserir('notas', dados);
      salvo(); onFechar();
    } catch (e) { erro((e as Error).message); }
  };
  const excluir = async () => {
    if (!base || !confirm('Excluir esta nota?')) return;
    try { await store.remover('notas', { id: base.id }); salvo(); onFechar(); } catch (e) { erro((e as Error).message); }
  };

  return (
    <Modal titulo={base ? 'Editar nota' : 'Nova nota'} aberto onFechar={onFechar}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <div className="space-y-2 rounded-card p-3" style={{ background: CORES_NOTA[f.cor] }}>
          <input autoFocus value={f.titulo} maxLength={120} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Título"
            className="w-full bg-transparent font-semibold placeholder:text-texto-sec focus:outline-none" />
          <textarea value={f.texto} rows={4} maxLength={5000} onChange={(e) => setF({ ...f, texto: e.target.value })} placeholder="Escreva sua nota…"
            className="w-full resize-y bg-transparent text-sm placeholder:text-texto-sec focus:outline-none" />
          <ul className="space-y-1">
            {f.checklist.map((c, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={c.feito} aria-label={c.texto} onChange={() => setF({ ...f, checklist: f.checklist.map((x, j) => (j === i ? { ...x, feito: !x.feito } : x)) })} />
                <span className={cx('flex-1', c.feito && 'text-texto-sec line-through')}>{c.texto}</span>
                <button type="button" aria-label="Remover item" onClick={() => setF({ ...f, checklist: f.checklist.filter((_, j) => j !== i) })} className="text-texto-sec hover:text-farol-vermelho"><X size={14} /></button>
              </li>
            ))}
          </ul>
          {f.checklist.length < 200 && (
            <div className="flex items-center gap-2">
              <Plus size={14} className="text-texto-sec" />
              <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Item de checklist (Enter para adicionar)"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }}
                className="flex-1 bg-transparent text-sm placeholder:text-texto-sec focus:outline-none" />
            </div>
          )}
        </div>
        <Campo rotulo="Cor">
          <div className="flex gap-2">{Object.entries(CORES_NOTA).map(([nome, cor]) => (
            <button key={nome} type="button" aria-label={NOMES_COR[nome]} title={NOMES_COR[nome]} onClick={() => setF({ ...f, cor: nome })}
              className={cx('h-7 w-7 rounded-full ring-1 ring-black/10', f.cor === nome && 'ring-2 ring-primary ring-offset-2')} style={{ background: cor }} />
          ))}</div>
        </Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Etiqueta">
            <Entrada value={f.etiqueta} maxLength={40} list="etiquetas-notas" onChange={(e) => setF({ ...f, etiqueta: e.target.value })} placeholder="Ex.: Reunião" />
            <datalist id="etiquetas-notas">{etiquetas.map((t) => <option key={t} value={t} />)}</datalist>
          </Campo>
          <Campo rotulo="Ligar a um plano ou projeto">
            <Selecao value={f.iniciativa_id} onChange={(e) => setF({ ...f, iniciativa_id: e.target.value })}>
              <option value="">Nenhum</option>
              {inis.map((i) => <option key={i.id} value={i.id}>{i.codigo} · {i.nome}</option>)}
            </Selecao>
          </Campo>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.fixada} onChange={(e) => setF({ ...f, fixada: e.target.checked })} /> Fixar no topo</label>
        <div className="flex items-center justify-between gap-2 pt-2">
          {base ? <Botao type="button" variante="fantasma" onClick={excluir}><Trash2 size={16} /> Excluir</Botao> : <span />}
          <div className="flex gap-2">
            <Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao>
            <Botao type="submit">Salvar</Botao>
          </div>
        </div>
      </form>
    </Modal>
  );
}
