import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, GripVertical } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useFiltroSalvo } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Avatar, BarraProgresso, Botao, Modal, Selecao, Selo, cx, useAviso } from '@/components/ui';
import { acoesValidas } from '@/domain/calc';
import { ETAPAS, transicaoKanban, type Etapa } from '@/domain/projetos';
import { podeEditarIniciativa } from '@/domain/permissions';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { COR_ETAPA, COR_PRAZO, textoErro, useProjetos, type LinhaProjeto, rotaDe, useModulo } from './dados';

export function Kanban() {
  const { eu } = useEu();
  const n = useNomes();
  const { erro, salvo } = useAviso();
  const cfg = useModulo();
  const { linhas } = useProjetos();
  const [f, setF] = useFiltroSalvo(`${cfg.tipo}:kanban`, { setor: '', responsavel: '' });
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<Etapa | null>(null);
  const [pendente, setPendente] = useState<{ l: LinhaProjeto; para: Etapa; texto: string } | null>(null);

  const visiveis = linhas.filter((l) => (!f.setor || l.p.setor_id === f.setor) && (!f.responsavel || l.p.responsavel_id === f.responsavel));

  function mover(l: LinhaProjeto, para: Etapa, confirmado = false) {
    const t = transicaoKanban(l.r.etapa, para, l.acoes);
    if (t.tipo === 'bloqueado') { if (t.motivo) erro(t.motivo); return; }
    if (t.confirmar && !confirmado) { setPendente({ l, para, texto: t.confirmar }); return; }
    (async () => {
      if (t.statusManual !== undefined) await store.atualizar('iniciativas', { id: l.p.id }, { status_manual: t.statusManual });
      if (t.concluirAcoes) {
        for (const a of acoesValidas(l.acoes).filter((a) => a.status !== 'Concluído')) {
          await store.atualizar('acoes', { id: a.id }, { status: 'Concluído', pct_conclusao: 100 });
        }
      }
      if (t.iniciarAcao) {
        const primeira = l.acoes.find((a) => a.status === 'Não Iniciado');
        if (primeira) await store.atualizar('acoes', { id: primeira.id }, { status: 'Em Andamento' });
      }
      salvo();
    })().catch((e) => erro(textoErro(e)));
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })}>
          <option value="">Todos os responsáveis</option>{n.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Selecao>
        <p className="ml-auto text-xs text-texto-sec">Arraste o card ou use "Mover para". O andamento vem das {cfg.tarefas.toLowerCase()}.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {ETAPAS.map((etapa) => {
          const cards = visiveis.filter((l) => l.r.etapa === etapa);
          return (
            <section key={etapa}
              onDragOver={(e) => { if (arrastando) { e.preventDefault(); setSobre(etapa); } }}
              onDragLeave={() => setSobre(null)}
              onDrop={(e) => { e.preventDefault(); setSobre(null); const l = visiveis.find((x) => x.p.id === arrastando); setArrastando(null); if (l) mover(l, etapa); }}
              className={cx('flex min-h-64 flex-col rounded-card border bg-fundo', sobre === etapa ? 'border-primary bg-lavanda/60' : 'border-borda')}>
              <header className="flex items-center gap-2 border-b border-borda px-3 py-2.5">
                <i className="h-2.5 w-2.5 rounded-full" style={{ background: COR_ETAPA[etapa] }} />
                <h3 className="text-sm font-semibold">{etapa}</h3>
                <span className="ml-auto rounded-full bg-white px-2 text-xs text-texto-sec">{cards.length}</span>
              </header>
              <div className="flex-1 space-y-2 p-2">
                {cards.map((l) => {
                  const pode = podeEditarIniciativa(eu, l.p);
                  return (
                    <article key={l.p.id} draggable={pode}
                      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setArrastando(l.p.id); }}
                      onDragEnd={() => { setArrastando(null); setSobre(null); }}
                      className={cx('rounded-lg border border-borda bg-white p-3 shadow-sm', pode && 'cursor-grab active:cursor-grabbing', arrastando === l.p.id && 'opacity-40')}
                      style={{ borderLeft: `3px solid ${COR_PRAZO[l.r.prazo]}` }}>
                      <div className="flex items-start gap-1">
                        {pode && <GripVertical size={14} className="mt-0.5 shrink-0 text-texto-sec/50" />}
                        <Link to={rotaDe(l.p)} className="text-sm font-medium leading-snug hover:text-primary">
                          <span className="text-texto-sec">{l.p.codigo}</span> {l.p.nome}
                        </Link>
                      </div>
                      <div className="mt-2"><BarraProgresso pct={l.r.pct} /></div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-texto-sec">
                        <Selo texto={l.r.prazo} /><Selo texto={l.p.prioridade} />
                        {l.r.fim && <span className="flex items-center gap-1"><CalendarDays size={12} />{fmtData(l.r.fim)}</span>}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 text-xs text-texto-sec">
                          <Avatar nome={n.pessoa(l.p.responsavel_id)} tamanho={20} /><span className="truncate">{n.pessoa(l.p.responsavel_id)}</span>
                        </span>
                        {pode && (
                          <select aria-label="Mover para" className="rounded border border-borda bg-white px-1 py-0.5 text-xs text-texto-sec" value=""
                            onChange={(e) => e.target.value && mover(l, e.target.value as Etapa)}>
                            <option value="">Mover para…</option>
                            {ETAPAS.filter((x) => x !== etapa).map((x) => <option key={x} value={x}>{x}</option>)}
                          </select>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-texto-sec">{l.r.concluidas}/{l.r.nAcoes} {cfg.tarefas.toLowerCase()}{l.r.atrasadas > 0 && <span className="text-farol-vermelho"> · {l.r.atrasadas} atrasada(s)</span>}</p>
                    </article>
                  );
                })}
                {!cards.length && <p className="px-2 py-6 text-center text-xs text-texto-sec">Nenhum {cfg.singular}</p>}
              </div>
            </section>
          );
        })}
      </div>
      <Modal titulo={`Mover para "${pendente?.para ?? ''}"`} aberto={!!pendente} onFechar={() => setPendente(null)}>
        <p className="text-sm">{pendente?.texto}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao variante="secundario" onClick={() => setPendente(null)}>Voltar</Botao>
          <Botao onClick={() => { if (pendente) mover(pendente.l, pendente.para, true); setPendente(null); }}>Confirmar</Botao>
        </div>
      </Modal>
    </>
  );
}
