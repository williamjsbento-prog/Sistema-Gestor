import { useState } from 'react';
import { ChevronRight, CornerDownRight, Plus, Trash2 } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { useExcluir } from '@/hooks/useExcluir';
import { Botao, CampoLinha, Cartao, Cadeado, Selecao, cx, useAviso } from '@/components/ui';
import { dentroDoLimite, textoUso } from '@/domain/planos';
import { MAX_NIVEIS_SETOR, arvoreSetores, caminhoSetor, motivoNaoMover, nivelSetor } from '@/domain/setores';

/** Setores e subclassificações (ex.: Operações › Logística › Expedição). */
export function AbaSetores() {
  const { plano } = useEu();
  const { dados: setores } = useTabela('setores');
  const excluir = useExcluir();
  const { erro } = useAviso();
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const principais = setores.filter((s) => !s.exemplo && !s.pai_id).length;
  const pode = dentroDoLimite(plano, 'setores', principais);
  const arvore = arvoreSetores(setores);
  const visiveis = arvore.filter((s) => {
    let pai = s.pai_id;
    while (pai) { if (fechados.has(pai)) return false; pai = setores.find((x) => x.id === pai)?.pai_id ?? null; }
    return true;
  });

  const criar = (pai: string | null) => {
    const cor = setores.find((s) => s.id === pai)?.cor ?? '#3B5BDB';
    store.inserir('setores', { nome: pai ? 'Nova subclassificação' : 'Novo setor', cor, pai_id: pai })
      .then(() => pai && setFechados((f) => { const n = new Set(f); n.delete(pai); return n; }))
      .catch((e) => erro(e.message));
  };
  const mover = (id: string, pai: string | null) => {
    const motivo = motivoNaoMover(setores, id, pai);
    if (motivo) return erro(motivo);
    if (!pai && !pode) return erro('Seu plano atingiu o limite de setores principais. Mantenha-o como subclassificação ou mude para o Profissional.');
    store.atualizar('setores', { id }, { pai_id: pai }).catch((e) => erro(e.message));
  };

  return (
    <Cartao className="max-w-3xl">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-texto-sec">{textoUso(plano, 'setores', principais)} · subclassificações ilimitadas</span>
        {pode
          ? <Botao onClick={() => criar(null)}><Plus size={16} /> Novo setor</Botao>
          : <Cadeado travado inline />}
      </div>
      <p className="mb-3 text-xs text-texto-sec">
        Organize em até {MAX_NIVEIS_SETOR} níveis (ex.: Operações › Logística › Expedição). O gestor de um setor também cuida das subclassificações dele.
      </p>
      <ul className="divide-y divide-borda">
        {visiveis.map((s) => {
          const nivel = s.nivel;
          const podeFilho = nivelSetor(setores, s.id) < MAX_NIVEIS_SETOR;
          return (
            <li key={s.id} className="group flex items-center gap-2 py-1.5" style={{ paddingLeft: nivel * 24 }}>
              {s.temFilhos ? (
                <button type="button" aria-label={fechados.has(s.id) ? 'Abrir' : 'Fechar'} className="text-texto-sec hover:text-primary"
                  onClick={() => setFechados((f) => { const n = new Set(f); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}>
                  <ChevronRight size={16} className={cx('transition-transform', !fechados.has(s.id) && 'rotate-90')} />
                </button>
              ) : <span className="w-4">{nivel > 0 && <CornerDownRight size={13} className="text-borda" />}</span>}
              <input type="color" value={s.cor} aria-label="Cor" className="h-7 w-7 shrink-0 cursor-pointer rounded border-0"
                onChange={(e) => store.atualizar('setores', { id: s.id }, { cor: e.target.value })} />
              <div className={cx('min-w-0 flex-1', nivel === 0 && 'font-medium')}>
                <CampoLinha valor={s.nome} salvar={(v) => store.atualizar('setores', { id: s.id }, { nome: v.trim().slice(0, 80) || s.nome })} />
              </div>
              <Selecao className="!w-40 !py-1 text-xs opacity-60 group-hover:opacity-100 focus:opacity-100" aria-label="Fica dentro de" value={s.pai_id ?? ''}
                onChange={(e) => mover(s.id, e.target.value || null)} title="Mover para dentro de outro setor">
                <option value="">Setor principal</option>
                {arvore.filter((o) => o.id !== s.id && !motivoNaoMover(setores, s.id, o.id)).map((o) => <option key={o.id} value={o.id}>Dentro de {caminhoSetor(setores, o.id)}</option>)}
              </Selecao>
              {podeFilho && (
                <button type="button" title="Adicionar subclassificação" aria-label="Adicionar subclassificação"
                  className="rounded p-1 text-texto-sec hover:bg-lavanda hover:text-primary" onClick={() => criar(s.id)}><Plus size={16} /></button>
              )}
              <button aria-label="Excluir" className="rounded p-1 text-texto-sec hover:text-farol-vermelho"
                onClick={() => excluir('setores', { id: s.id }, s.temFilhos ? 'Setor e suas subclassificações' : 'Setor')}><Trash2 size={16} /></button>
            </li>
          );
        })}
        {!setores.length && <li className="py-6 text-center text-sm text-texto-sec">Nenhum setor ainda.</li>}
      </ul>
    </Cartao>
  );
}
