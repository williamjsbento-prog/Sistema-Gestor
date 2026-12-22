import { useEffect, useState } from 'react';
import { useEu } from '@/auth/AuthProvider';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, Cadeado, Campo, Entrada, Modal, Selecao, Texto, useAviso } from '@/components/ui';
import { podeEditarAcao, podeEditarIniciativa } from '@/domain/permissions';
import { temRecurso } from '@/domain/planos';
import { store } from '@/store';
import type { Acao, AcaoStatus, Iniciativa } from '@/types/db';

const STATUS: AcaoStatus[] = ['Não Iniciado', 'Em Andamento', 'Concluído', 'Cancelado'];

/** Tarefa no formato 5W2H: o quê, por quê, onde, quando, quem, como e quanto. */
export function DetalheTarefa({ acao, iniciativa, onFechar }: { acao: Acao | null; iniciativa?: Iniciativa; onFechar: () => void }) {
  const { eu, plano } = useEu();
  const n = useNomes();
  const { salvo, erro } = useAviso();
  const [f, setF] = useState<Partial<Acao>>({});
  useEffect(() => { if (acao) setF(acao); }, [acao]);
  if (!acao || !iniciativa) return null;
  const pode = podeEditarAcao(eu, acao, iniciativa);
  const plena = podeEditarIniciativa(eu, iniciativa);
  const pro = temRecurso(plano, 'acao5w2h');

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (f.inicio && f.fim && f.fim < f.inicio) return erro('O fim não pode ser antes do início.');
    const patch: Partial<Acao> = {
      por_que: f.por_que || null, inicio: f.inicio || null, fim: f.fim || null, status: f.status, pct_conclusao: Number(f.pct_conclusao ?? 0), observacao: f.observacao || null,
    };
    if (plena) Object.assign(patch, { o_que: (f.o_que ?? '').trim() || acao!.o_que, responsavel_id: f.responsavel_id || null, apoio_id: f.apoio_id || null });
    if (pro) Object.assign(patch, { onde: f.onde || null, como: f.como || null, quanto: f.quanto === null || f.quanto === undefined || (f.quanto as unknown) === '' ? null : Number(f.quanto) });
    if (patch.status === 'Concluído') patch.pct_conclusao = 100;
    try { await store.atualizar('acoes', { id: acao!.id }, patch); salvo(); onFechar(); }
    catch (e2) { erro((e2 as Error).message); }
  }
  const set = (k: keyof Acao) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const pessoas = n.usuarios.filter((u) => u.ativo);

  return (
    <Modal titulo="Tarefa (5W2H)" aberto={!!acao} onFechar={onFechar} largura="max-w-2xl">
      <form onSubmit={salvar} className="space-y-4">
        <fieldset disabled={!pode} className="space-y-4">
          <Campo rotulo="O quê? (What)"><Entrada maxLength={500} disabled={!plena} value={f.o_que ?? ''} onChange={set('o_que')} /></Campo>
          <Campo rotulo="Por quê? (Why)"><Texto rows={2} maxLength={4000} value={f.por_que ?? ''} onChange={set('por_que')} placeholder="Qual causa esta tarefa ataca?" /></Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Quem? Responsável (Who)">
              <Selecao disabled={!plena} value={f.responsavel_id ?? ''} onChange={set('responsavel_id')}><option value="">—</option>{pessoas.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao>
            </Campo>
            <Campo rotulo="Apoio">
              <Selecao disabled={!plena} value={f.apoio_id ?? ''} onChange={set('apoio_id')}><option value="">—</option>{pessoas.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</Selecao>
            </Campo>
            <Campo rotulo="Quando? Início (When)"><Entrada type="date" value={f.inicio ?? ''} onChange={set('inicio')} /></Campo>
            <Campo rotulo="Prazo"><Entrada type="date" min={f.inicio ?? undefined} value={f.fim ?? ''} onChange={set('fim')} /></Campo>
          </div>
          {pro ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo rotulo="Onde? (Where)"><Entrada maxLength={500} value={f.onde ?? ''} onChange={set('onde')} /></Campo>
              <Campo rotulo="Como? (How)"><Entrada maxLength={2000} value={f.como ?? ''} onChange={set('como')} /></Campo>
              <Campo rotulo="Quanto custa? R$ (How much)"><Entrada type="number" min={0} step="0.01" value={f.quanto ?? ''} onChange={set('quanto')} /></Campo>
            </div>
          ) : <Cadeado travado />}
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Status">
              <Selecao value={f.status} onChange={set('status')}>{STATUS.map((s) => <option key={s}>{s}</option>)}</Selecao>
            </Campo>
            <Campo rotulo="% concluído">
              <Selecao value={String(f.pct_conclusao ?? 0)} onChange={set('pct_conclusao')}>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i * 10}>{i * 10}%</option>)}</Selecao>
            </Campo>
          </div>
          <Campo rotulo="Observações"><Texto rows={2} maxLength={4000} value={f.observacao ?? ''} onChange={set('observacao')} /></Campo>
        </fieldset>
        <div className="flex justify-end gap-2 border-t border-borda pt-4">
          <Botao type="button" variante="secundario" onClick={onFechar}>{pode ? 'Cancelar' : 'Fechar'}</Botao>
          {pode && <Botao type="submit">Salvar</Botao>}
        </div>
      </form>
    </Modal>
  );
}
