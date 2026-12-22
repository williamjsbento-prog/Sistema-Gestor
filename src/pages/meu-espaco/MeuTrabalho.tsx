import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Circle, CheckCircle2, ChevronDown } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { BarraProgresso, Cartao, Selo, cx, useAviso } from '@/components/ui';
import { diasEntre, hojeISO, resumoIniciativa, statusPrazoAcao } from '@/domain/calc';
import { fmtData } from '@/lib/format';
import type { Acao } from '@/types/db';

/** Estilo "Minhas tarefas": ações agrupadas por prazo, concluir com um clique. */
export function MeuTrabalho() {
  const { eu } = useEu();
  const { dados: acoes } = useTabela('acoes');
  const { dados: inis } = useTabela('iniciativas');
  const { salvo, erro } = useAviso();
  const [verConcluidas, setVerConcluidas] = useState(false);
  const hoje = hojeISO();
  const mes = hoje.slice(0, 7);

  const minhas = acoes.filter((a) => (a.responsavel_id === eu.id || a.apoio_id === eu.id) && a.status !== 'Cancelado');
  const pendentes = minhas.filter((a) => a.status !== 'Concluído');
  const concluidas = minhas.filter((a) => a.status === 'Concluído');
  const grupos = useMemo(() => ({
    atrasadas: pendentes.filter((a) => statusPrazoAcao(a, hoje) === 'Fora Previsto'),
    semana: pendentes.filter((a) => a.fim && a.fim >= hoje && diasEntre(hoje, a.fim) <= 7),
    proximas: pendentes.filter((a) => !a.fim ? false : diasEntre(hoje, a.fim) > 7),
  }), [pendentes, hoje]);

  const pct = minhas.length ? Math.round((concluidas.length / minhas.length) * 100) : 0;
  const origem = (a: Acao) => inis.find((i) => i.id === a.iniciativa_id);
  const concluir = (a: Acao) => store.atualizar('acoes', { id: a.id }, { status: 'Concluído' }).then(salvo).catch((e) => erro(e.message));

  const meusProjetos = inis.filter((i) => i.responsavel_id === eu.id || i.apoio_id === eu.id || minhas.some((a) => a.iniciativa_id === i.id));

  const Linha = ({ a }: { a: Acao }) => {
    const o = origem(a);
    return (
      <li className="flex items-center gap-3 border-t border-borda py-2.5 first:border-0">
        <button aria-label="Concluir" onClick={() => concluir(a)} className="text-texto-sec hover:text-farol-verde"><Circle size={22} /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{a.o_que}</p>
          {o && <Link to={`/${o.tipo === 'plano' ? 'planos' : 'projetos'}/${o.id}`} className="text-xs text-texto-sec hover:text-primary">{o.codigo} · {o.nome}</Link>}
        </div>
        <span className={cx('text-xs', statusPrazoAcao(a, hoje) === 'Fora Previsto' ? 'text-farol-vermelho' : 'text-texto-sec')}>{fmtData(a.fim)}</span>
      </li>
    );
  };
  const Grupo = ({ titulo, itens }: { titulo: string; itens: Acao[] }) => itens.length ? (
    <div className="mb-4"><p className="mb-1 text-sm font-semibold">{titulo} <span className="text-texto-sec">({itens.length})</span></p><ul>{itens.map((a) => <Linha key={a.id} a={a} />)}</ul></div>
  ) : null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Pendentes', pendentes.length], ['Atrasadas', grupos.atrasadas.length],
          ['Concluídas no mês', concluidas.filter((a) => a.conclusao?.startsWith(mes)).length], ['Minha conclusão', `${pct}%`]]
          .map(([r, v]) => <Cartao key={r}><p className="text-xs text-texto-sec">{r}</p><p className="text-2xl font-semibold">{v}</p></Cartao>)}
      </div>
      <Cartao>
        <p className="mb-3 font-semibold">Minhas ações</p>
        {!pendentes.length && <p className="text-sm text-texto-sec">Nenhuma ação pendente. Quando alguém colocar você como responsável ou apoio, ela aparece aqui.</p>}
        <Grupo titulo="Atrasadas" itens={grupos.atrasadas} />
        <Grupo titulo="Hoje e esta semana" itens={grupos.semana} />
        <Grupo titulo="Próximas" itens={grupos.proximas} />
        {concluidas.length > 0 && (
          <>
            <button onClick={() => setVerConcluidas(!verConcluidas)} className="flex items-center gap-1 text-sm text-texto-sec">
              <ChevronDown size={16} className={cx(verConcluidas && 'rotate-180')} /> Concluídas ({concluidas.length})
            </button>
            {verConcluidas && <ul className="mt-2">{concluidas.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-1.5 text-sm text-texto-sec">
                <CheckCircle2 size={20} className="text-farol-verde" /><span className="flex-1 line-through">{a.o_que}</span>{fmtData(a.conclusao)}
              </li>))}</ul>}
          </>
        )}
      </Cartao>
      {meusProjetos.length > 0 && (
        <div>
          <p className="mb-2 font-semibold">Meus planos e projetos</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {meusProjetos.map((i) => {
              const r = resumoIniciativa(i, acoes.filter((a) => a.iniciativa_id === i.id), hoje);
              const papel = i.responsavel_id === eu.id ? 'Responsável' : i.apoio_id === eu.id ? 'Apoio' : 'Executa ações';
              return (
                <Link key={i.id} to={`/${i.tipo === 'plano' ? 'planos' : 'projetos'}/${i.id}`}>
                  <Cartao className="h-full hover:border-primary">
                    <div className="mb-2 flex items-start justify-between gap-2"><p className="text-sm font-medium">{i.codigo} · {i.nome}</p><Selo texto={r.prazo} /></div>
                    <BarraProgresso pct={r.pct} />
                    <p className="mt-2 text-xs text-roxo">{papel}</p>
                  </Cartao>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
