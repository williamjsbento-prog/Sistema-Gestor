import { useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Avatar, Selo, cx, useAviso } from '@/components/ui';
import { hojeISO, statusPrazoAcao } from '@/domain/calc';
import { podeEditarAcao, podeEditarIniciativa } from '@/domain/permissions';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import type { Acao, AcaoStatus, Iniciativa } from '@/types/db';
import { DetalheTarefa } from './DetalheTarefa';

const COLUNAS: { status: AcaoStatus; cor: string }[] = [
  { status: 'Não Iniciado', cor: '#ADB5BD' }, { status: 'Em Andamento', cor: '#3B5BDB' },
  { status: 'Concluído', cor: '#12B886' }, { status: 'Cancelado', cor: '#868E96' },
];

/** Quadro de tarefas (estilo Asana): arrastar muda o status; clicar abre o 5W2H. */
export function QuadroTarefas({ iniciativa }: { iniciativa: Iniciativa }) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro } = useAviso();
  const hoje = hojeISO();
  const { dados } = useTabela('acoes', { iniciativa_id: iniciativa.id });
  const acoes = [...dados].sort((a, b) => a.ordem - b.ordem);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<AcaoStatus | null>(null);
  const [aberta, setAberta] = useState<Acao | null>(null);
  const plena = podeEditarIniciativa(eu, iniciativa);

  async function mover(a: Acao, status: AcaoStatus) {
    if (a.status === status) return;
    const pct = status === 'Concluído' ? 100 : status === 'Não Iniciado' ? 0 : a.pct_conclusao >= 100 ? 90 : Math.max(a.pct_conclusao, status === 'Em Andamento' ? 10 : 0);
    try { await store.atualizar('acoes', { id: a.id }, { status, pct_conclusao: pct }); } catch (e) { erro((e as Error).message); }
  }
  async function nova(status: AcaoStatus) {
    try {
      await store.inserir('acoes', { iniciativa_id: iniciativa.id, o_que: 'Nova tarefa', status, responsavel_id: iniciativa.responsavel_id, inicio: hoje, ordem: acoes.length });
    } catch (e) { erro((e as Error).message); }
  }

  return (
    <>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {COLUNAS.map(({ status, cor }) => {
          const cards = acoes.filter((a) => a.status === status);
          return (
            <section key={status}
              onDragOver={(e) => { if (arrastando) { e.preventDefault(); setSobre(status); } }}
              onDragLeave={() => setSobre(null)}
              onDrop={(e) => { e.preventDefault(); setSobre(null); const a = acoes.find((x) => x.id === arrastando); setArrastando(null); if (a) mover(a, status); }}
              className={cx('flex min-h-56 flex-col rounded-card border bg-fundo', sobre === status ? 'border-primary bg-lavanda/60' : 'border-borda')}>
              <header className="flex items-center gap-2 border-b border-borda px-3 py-2.5">
                <i className="h-2.5 w-2.5 rounded-full" style={{ background: cor }} />
                <h3 className="text-sm font-semibold">{status}</h3>
                <span className="ml-auto rounded-full bg-white px-2 text-xs text-texto-sec">{cards.length}</span>
              </header>
              <div className="flex-1 space-y-2 p-2">
                {cards.map((a) => {
                  const pode = podeEditarAcao(eu, a, iniciativa);
                  const prazo = statusPrazoAcao(a, hoje);
                  return (
                    <article key={a.id} draggable={pode} onClick={() => setAberta(a)}
                      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setArrastando(a.id); }}
                      onDragEnd={() => { setArrastando(null); setSobre(null); }}
                      className={cx('cursor-pointer rounded-lg border border-borda bg-white p-3 text-sm shadow-sm hover:border-primary', arrastando === a.id && 'opacity-40')}>
                      <p className={cx('font-medium leading-snug', a.status === 'Concluído' && 'text-texto-sec line-through')}>{a.o_que}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-texto-sec">
                        {a.status !== 'Cancelado' && a.status !== 'Concluído' && <Selo texto={prazo} />}
                        {a.fim && <span className="flex items-center gap-1"><CalendarDays size={12} />{fmtData(a.fim)}</span>}
                        {a.pct_conclusao > 0 && a.pct_conclusao < 100 && <span>{a.pct_conclusao}%</span>}
                      </div>
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-texto-sec">
                        <Avatar nome={n.pessoa(a.responsavel_id)} tamanho={20} /><span className="truncate">{n.pessoa(a.responsavel_id)}</span>
                      </div>
                    </article>
                  );
                })}
                {plena && status !== 'Cancelado' && (
                  <button onClick={() => nova(status)} className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-borda py-2 text-xs text-texto-sec hover:border-primary hover:text-primary">
                    <Plus size={13} /> Tarefa
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <DetalheTarefa acao={aberta} iniciativa={iniciativa} onFechar={() => setAberta(null)} />
    </>
  );
}
