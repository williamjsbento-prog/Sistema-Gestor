import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Bar, BarChart, Cell, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useNomes } from '@/hooks/useDadosBase';
import { Cartao, Selecao } from '@/components/ui';
import { useFiltroSalvo } from '@/hooks/useTabela';
import { acoesValidas } from '@/domain/calc';
import { ETAPAS, pontosAtencao } from '@/domain/projetos';
import { MESES } from '@/lib/format';
import { nivelRisco } from '@/domain/termo';
import { useTabela } from '@/hooks/useTabela';
import { COR_ETAPA, COR_PRAZO, useProjetos, useModulo } from './dados';

const eixo = { fontSize: 11, fill: '#6B7280' };

function Grafico({ titulo, children, className = '' }: { titulo: string; children: React.ReactNode; className?: string }) {
  return (
    <Cartao className={className}>
      <h3 className="mb-3 text-sm font-semibold">{titulo}</h3>
      <div className="h-64">{children}</div>
    </Cartao>
  );
}

export function PainelProjetos() {
  const n = useNomes();
  const cfg = useModulo();
  const { linhas: todas, hoje } = useProjetos();
  const [f, setF] = useFiltroSalvo(`${cfg.tipo}:painel`, { setor: '' });
  const linhas = todas.filter((l) => !f.setor || l.p.setor_id === f.setor);
  const ativos = linhas.filter((l) => l.r.etapa !== 'Cancelado' && l.p.status_manual !== 'rascunho');
  const { dados: riscos } = useTabela('projeto_riscos');
  const riscosAltos = cfg.tipo === 'projeto' ? riscos.filter((x) => x.status === 'aberto' && nivelRisco(x.probabilidade, x.impacto) === 'Alto'
    && ativos.some((l) => l.p.id === x.iniciativa_id && l.r.etapa !== 'Concluído')) : [];

  const numeros = useMemo(() => {
    const abertos = ativos.filter((l) => l.r.etapa !== 'Concluído');
    const acoes = ativos.flatMap((l) => acoesValidas(l.acoes));
    return {
      total: ativos.length,
      conclusao: ativos.length ? Math.round(ativos.reduce((s, l) => s + l.r.pct, 0) / ativos.length) : 0,
      andamento: ativos.filter((l) => l.r.etapa === 'Em andamento').length,
      concluidos: ativos.filter((l) => l.r.etapa === 'Concluído').length,
      atrasados: abertos.filter((l) => l.r.prazo === 'Atrasado').length,
      atencao: abertos.filter((l) => l.r.prazo === 'Atenção').length,
      acoesAtrasadas: ativos.reduce((s, l) => s + l.r.atrasadas, 0),
      acoes: acoes.length,
    };
  }, [ativos]);

  const porSetor = useMemo(() => {
    const m = new Map<string, Record<string, number | string>>();
    for (const l of ativos) {
      const nome = n.setor(l.p.setor_id)?.nome ?? 'Sem setor';
      const r = m.get(nome) ?? { nome };
      r[l.r.prazo] = Number(r[l.r.prazo] ?? 0) + 1;
      m.set(nome, r);
    }
    return [...m.values()];
  }, [ativos, n]);

  const porEtapa = ETAPAS.map((e) => ({ etapa: e, qtd: linhas.filter((l) => l.r.etapa === e).length }));
  const porProjeto = [...ativos].sort((a, b) => b.r.pct - a.r.pct).slice(0, 12)
    .map((l) => ({ nome: l.p.codigo, titulo: l.p.nome, pct: l.r.pct, tempo: l.r.pctTempo ?? 0 }));

  // Ações previstas para terminar × concluídas, mês a mês no ano corrente.
  const ano = hoje.slice(0, 4);
  const porMes = MESES.map((mes, i) => {
    const p = `${ano}-${String(i + 1).padStart(2, '0')}`;
    const as = ativos.flatMap((l) => acoesValidas(l.acoes));
    return { mes, previstas: as.filter((a) => a.fim?.startsWith(p)).length, concluidas: as.filter((a) => a.conclusao?.startsWith(p)).length };
  });

  const grupos = pontosAtencao(linhas.map((l) => ({ id: l.p.id, nome: l.p.nome, responsavel_id: l.p.responsavel_id, atualizado_em: l.p.atualizado_em, resumo: l.r })), hoje, n.pessoa);
  const nomeDe = (id: string) => { const l = linhas.find((x) => x.p.id === id)!; return `${l.p.codigo} · ${l.p.nome}`; };

  const Celula = ({ rotulo, valor, cor }: { rotulo: string; valor: React.ReactNode; cor?: string }) => (
    <div className="border-borda px-4 py-3 [&:not(:first-child)]:border-l">
      <p className="text-xs text-texto-sec">{rotulo}</p>
      <p className="mt-0.5 text-2xl font-semibold" style={{ color: cor }}>{valor}</p>
    </div>
  );

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
      </div>
      <Cartao className="mb-4 grid grid-cols-2 p-0 sm:grid-cols-4 lg:grid-cols-7">
        <Celula rotulo={`${cfg.titulo.split(' ')[0]} ativos`} valor={numeros.total} />
        <Celula rotulo="Progresso geral" valor={`${numeros.conclusao}%`} cor="#3B5BDB" />
        <Celula rotulo="Em andamento" valor={numeros.andamento} />
        <Celula rotulo="Concluídos" valor={numeros.concluidos} cor="#087F5B" />
        <Celula rotulo="Atrasados" valor={numeros.atrasados} cor={numeros.atrasados ? '#E03131' : undefined} />
        <Celula rotulo="Prazo próximo" valor={numeros.atencao} cor={numeros.atencao ? '#B07000' : undefined} />
        <Celula rotulo={`${cfg.tarefas} atrasadas`} valor={`${numeros.acoesAtrasadas}/${numeros.acoes}`} />
      </Cartao>
      {riscosAltos.length > 0 && (
        <Cartao className="mb-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-farol-vermelho"><AlertTriangle size={15} /> Riscos altos em aberto ({riscosAltos.length})</p>
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            {riscosAltos.map((x) => (
              <li key={x.id}><Link to={`/projetos/${x.iniciativa_id}`} className="hover:text-primary">{x.descricao}<span className="block text-xs text-texto-sec">{nomeDe(x.iniciativa_id)} · {n.pessoa(x.responsavel_id)}</span></Link></li>
            ))}
          </ul>
        </Cartao>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Grafico titulo="% concluído × % do tempo decorrido">
          <ResponsiveContainer>
            <BarChart data={porProjeto} margin={{ left: -20 }}>
              <CartesianGrid vertical={false} stroke="#EEF0F4" />
              <XAxis dataKey="nome" tick={eixo} /><YAxis tick={eixo} domain={[0, 100]} unit="%" />
              <Tooltip formatter={(v: number) => `${v}%`} labelFormatter={(_, p) => p?.[0]?.payload?.titulo ?? ''} />
              <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span className="text-texto-sec">{v}</span>} />
              <Bar dataKey="pct" name="Concluído" fill="#3B5BDB" radius={[3, 3, 0, 0]} />
              <Bar dataKey="tempo" name="Tempo decorrido" fill="#C5CDF5" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Grafico>
        <Grafico titulo={`Prazo dos ${cfg.singular}s por setor`}>
          <ResponsiveContainer>
            <BarChart data={porSetor} layout="vertical" margin={{ left: 10 }}>
              <CartesianGrid horizontal={false} stroke="#EEF0F4" />
              <XAxis type="number" tick={eixo} allowDecimals={false} /><YAxis type="category" dataKey="nome" tick={eixo} width={90} />
              <Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span className="text-texto-sec">{v}</span>} />
              {['Atrasado', 'Atenção', 'No prazo', 'Concluído', 'Sem data'].map((k) => <Bar key={k} dataKey={k} stackId="a" fill={COR_PRAZO[k]} />)}
            </BarChart>
          </ResponsiveContainer>
        </Grafico>
        <Grafico titulo={`${cfg.tarefas} previstas × concluídas por mês (${ano})`}>
          <ResponsiveContainer>
            <LineChart data={porMes} margin={{ left: -20 }}>
              <CartesianGrid vertical={false} stroke="#EEF0F4" />
              <XAxis dataKey="mes" tick={eixo} /><YAxis tick={eixo} allowDecimals={false} />
              <Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span className="text-texto-sec">{v}</span>} />
              <Line dataKey="previstas" name="Previstas" stroke="#ADB5BD" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line dataKey="concluidas" name="Concluídas" stroke="#12B886" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Grafico>
        <Grafico titulo={`${cfg.titulo.split(' ')[0]} por etapa`}>
          <ResponsiveContainer>
            <BarChart data={porEtapa} margin={{ left: -20 }}>
              <CartesianGrid vertical={false} stroke="#EEF0F4" />
              <XAxis dataKey="etapa" tick={eixo} /><YAxis tick={eixo} allowDecimals={false} /><Tooltip />
              <Bar dataKey="qtd" name="Projetos" radius={[3, 3, 0, 0]}>
                {porEtapa.map((e) => <Cell key={e.etapa} fill={COR_ETAPA[e.etapa]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Grafico>
      </div>

      <h2 className="mb-2 mt-6 flex items-center gap-2 text-lg font-semibold"><AlertTriangle size={18} className="text-farol-amarelo" /> Pontos de atenção</h2>
      {!grupos.length && <Cartao><p className="text-sm text-texto-sec">Nada pedindo atenção agora.</p></Cartao>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {grupos.map((g) => (
          <Cartao key={g.id}>
            <div className="flex items-baseline justify-between"><h3 className="font-semibold">{g.titulo}</h3><span className="text-sm text-texto-sec">{g.itens.length}</span></div>
            <p className="mb-2 text-xs text-texto-sec">{g.explicacao}</p>
            <ul className="space-y-1 text-sm">
              {g.itens.slice(0, 6).map((i) => (
                <li key={i.id} className="flex justify-between gap-2">
                  <Link to={`${cfg.rota}/${i.id}`} className="truncate hover:text-primary">{nomeDe(i.id)}</Link>
                  <span className="shrink-0 text-xs text-texto-sec">{i.detalhe}</span>
                </li>
              ))}
              {g.itens.length > 6 && <li className="text-xs text-texto-sec">+ {g.itens.length - 6}</li>}
            </ul>
          </Cartao>
        ))}
      </div>
    </>
  );
}
