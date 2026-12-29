import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CalendarClock, ClipboardCheck, FileClock, FileSignature, FolderKanban, Gauge, PieChart, Plus, ShieldAlert } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, Cartao, Selecao, cx } from '@/components/ui';
import { diasEntre, farolKpi, farolObjetivo, hojeISO } from '@/domain/calc';
import { avancoObjetivo } from '@/domain/projetos';
import { acoesEmAtraso, entregasPorMes, saudacao } from '@/domain/painel';
import { codigoNc, ncAtiva, resumoNc } from '@/domain/naoConformidades';
import { etapaAtual, rotuloRevisao, situacaoRevisao } from '@/domain/documentos';
import { fmtDataLonga, MESES } from '@/lib/format';
import { useProjetos, rotaDe } from '@/pages/projetos/dados';
import { RegistroRapidoNc } from '@/pages/nc/RegistroRapidoNc';
import type { Farol } from '@/domain/calc';

const COR_FAROL: Record<Farol, string> = { verde: '#12B886', amarelo: '#F59F00', vermelho: '#E03131', cinza: '#ADB5BD' };
const corPct = (p: number) => (p >= 75 ? '#12B886' : p >= 50 ? '#3B5BDB' : p >= 35 ? '#F59F00' : '#E03131');

/** Painel inicial: números do topo, saúde da estratégia (BSC), o que precisa de atenção e execução. */
export function Painel() {
  const { eu } = useEu();
  const n = useNomes();
  const hoje = hojeISO();
  const [setor, setSetor] = useState('');
  const [novaNc, setNovaNc] = useState(false);
  const { linhas: todas } = useProjetos({ tipo: 'todos' });
  const { dados: kpis } = useTabela('kpis');
  const { dados: lancs } = useTabela('kpi_lancamentos');
  const { dados: perspectivas } = useTabela('perspectivas');
  const { dados: ncsTodas } = useTabela('nao_conformidades');
  const { dados: docs } = useTabela('documentos');
  const { dados: versoes } = useTabela('documento_versoes');
  const { dados: aprovacoes } = useTabela('documento_aprovacoes');

  const noSetor = (id: string | null) => !setor || id === setor;
  const linhas = todas.filter((l) => noSetor(l.p.setor_id));
  const ativas = linhas.filter((l) => l.r.etapa !== 'Concluído' && l.r.etapa !== 'Cancelado');
  const acoes = useMemo(() => linhas.flatMap((l) => l.acoes.map((a) => ({ ...a, ini: l.p }))), [linhas]);
  const atrasadas = acoesEmAtraso(acoes, hoje);
  const abertas = acoes.filter((a) => a.status !== 'Cancelado' && a.status !== 'Concluído' && a.pct_conclusao < 100);
  const conclusao = ativas.length ? Math.round(ativas.reduce((s, l) => s + l.r.pct, 0) / ativas.length) : 0;

  const farolDe = useMemo(() => {
    const m = new Map<string, Farol>();
    for (const k of kpis) m.set(k.id, farolKpi(k, lancs.filter((l) => l.kpi_id === k.id)));
    return m;
  }, [kpis, lancs]);
  const kpisSetor = kpis.filter((k) => noSetor(k.setor_id));
  const vermelhos = kpisSetor.filter((k) => farolDe.get(k.id) === 'vermelho');
  const ncs = ncsTodas.filter((x) => noSetor(x.setor_id));
  const rNc = resumoNc(ncs, hoje);

  // BSC: por perspectiva, o farol de cada objetivo (pior KPI ligado) e o avanço médio das iniciativas ligadas.
  const { dados: objetivos } = useTabela('objetivos');
  const bsc = [...perspectivas].sort((a, b) => a.ordem - b.ordem).map((p) => {
    const objs = objetivos.filter((o) => o.perspectiva_id === p.id);
    const farois = objs.map((o) => farolObjetivo(kpis.filter((k) => k.objetivo_id === o.id).map((k) => farolDe.get(k.id) ?? 'cinza')));
    const pct = avancoObjetivo(todas.filter((l) => l.objetivos.some((id) => objs.some((o) => o.id === id))).map((l) => l.r));
    const conta = (f: Farol) => farois.filter((x) => x === f).length;
    return { p, objs: objs.length, verde: conta('verde'), amarelo: conta('amarelo'), vermelho: conta('vermelho'), pct };
  });

  // Precisa de atenção: o que pede ação de alguém, do mais grave para o menos.
  const minhasAprov = aprovacoes.filter((a) => {
    if (a.aprovador_id !== eu.id) return false;
    const v = versoes.find((x) => x.id === a.versao_id);
    return !!v && etapaAtual(v, aprovacoes).daVez(a);
  });
  const atencao: { cor: string; icone: ReactNode; titulo: string; texto: string; rota: string }[] = [
    ...atrasadas.slice(0, 2).map((a) => ({ cor: '#E03131', icone: <AlertTriangle size={16} />, titulo: `Atrasada há ${diasEntre(a.fim!, hoje)} dias`,
      texto: `${a.ini.codigo} · ${a.o_que}`, rota: rotaDe(a.ini) })),
    ...vermelhos.slice(0, 2).map((k) => ({ cor: '#F59F00', icone: <Gauge size={16} />, titulo: 'KPI fora da meta', texto: k.nome, rota: `/kpis/${k.id}` })),
    ...ncs.filter((x) => ncAtiva(x) && x.gravidade === 'alta').slice(0, 2).map((x) => ({ cor: '#C2255C', icone: <ShieldAlert size={16} />,
      titulo: 'NC de gravidade alta', texto: `${codigoNc(x)} · ${x.descricao}`, rota: `/nao-conformidades/${x.id}` })),
    ...minhasAprov.slice(0, 2).flatMap((a) => {
      const v = versoes.find((x) => x.id === a.versao_id); const d = docs.find((x) => x.id === v?.documento_id);
      return d && v ? [{ cor: '#7048E8', icone: <FileSignature size={16} />, titulo: a.etapa === 'revisao' ? 'Documento para revisar' : 'Documento para aprovar',
        texto: `${d.codigo} · ${d.titulo} · ${rotuloRevisao(v.numero)}`, rota: `/documentos/${d.id}?aba=revisao` }] : [];
    }),
    ...docs.filter((d) => d.status === 'vigente' && noSetor(d.setor_id) && situacaoRevisao(d.proxima_revisao, hoje) === 'vencida').slice(0, 1)
      .map((d) => ({ cor: '#1C7ED6', icone: <FileClock size={16} />, titulo: 'Revisão vencida', texto: `${d.codigo} · ${d.titulo}`, rota: `/documentos/${d.id}` })),
  ];

  const meses = entregasPorMes(acoes, hoje);
  const maxMes = Math.max(1, ...meses.flatMap((m) => [m.concluidas, m.atrasadas]));

  const porSetor = n.setores.filter((s) => !s.pai_id).map((s) => {
    const ls = ativas.filter((l) => l.p.setor_id && (l.p.setor_id === s.id || n.setores.find((x) => x.id === l.p.setor_id)?.nome.startsWith(s.nome + ' ›')));
    return { s, qtd: ls.length, pct: ls.length ? Math.round(ls.reduce((t, l) => t + l.r.pct, 0) / ls.length) : 0 };
  }).filter((x) => x.qtd).sort((a, b) => b.pct - a.pct).slice(0, 6);

  const prazos = abertas.filter((a) => a.fim && a.fim >= hoje).sort((a, b) => a.fim!.localeCompare(b.fim!)).slice(0, 4);
  const primeiroNome = eu.nome.split(' ')[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-texto-sec">{fmtDataLonga()}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-marinho">{saudacao(new Date().getHours())}, {primeiroNome}</h1>
          <p className="mt-1 text-sm text-texto-sec">Veja como a estratégia está andando hoje.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Selecao className="!w-auto !rounded-[10px] !py-2.5 font-medium shadow-sm" value={setor} onChange={(e) => setSetor(e.target.value)} aria-label="Setor">
            <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </Selecao>
          {eu.perfil !== 'leitor' && <Botao className="!rounded-[10px] !py-2.5" onClick={() => setNovaNc(true)}><Plus size={16} /> Registrar NC</Botao>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Numero icone={<PieChart size={18} />} cor="#3B5BDB" rotulo="Conclusão geral" valor={`${conclusao}%`} detalhe="média dos planos e projetos ativos" rota="/projetos" />
        <Numero icone={<FolderKanban size={18} />} cor="#7048E8" rotulo="Em andamento" valor={ativas.length}
          detalhe={`${ativas.filter((l) => l.p.tipo === 'plano').length} planos · ${ativas.filter((l) => l.p.tipo !== 'plano').length} projetos`} rota="/planos" />
        <Numero icone={<AlertTriangle size={18} />} cor="#E03131" rotulo="Ações atrasadas" valor={atrasadas.length} alerta={atrasadas.length > 0}
          detalhe={`de ${abertas.length} ações abertas`} rota="/acoes" />
        <Numero icone={<Gauge size={18} />} cor="#F59F00" rotulo="KPIs no vermelho" valor={vermelhos.length} alerta={vermelhos.length > 0}
          detalhe={`de ${kpisSetor.length} indicadores`} rota="/kpis" />
        <Numero icone={<ShieldAlert size={18} />} cor="#C2255C" rotulo="NCs em aberto" valor={rNc.abertas} alerta={rNc.altas > 0}
          destaque={rNc.altas ? `${rNc.altas} ${rNc.altas === 1 ? 'alta' : 'altas'}` : undefined}
          detalhe={rNc.tempoMedio == null ? 'nenhuma encerrada ainda' : `tempo médio ${rNc.tempoMedio} dias`} rota="/nao-conformidades" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <Bloco titulo="Saúde da estratégia (BSC)" link={{ rotulo: 'Ver mapa', rota: '/estrategia' }}>
          {bsc.length === 0 && <p className="text-sm text-texto-sec">Monte o mapa estratégico para ver aqui o andamento de cada perspectiva.</p>}
          <ul className="divide-y divide-borda/60">
            {bsc.map(({ p, objs, verde, amarelo, vermelho, pct }) => (
              <li key={p.id} className="flex items-center gap-4 py-3.5">
                <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: p.cor }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.nome} <span className="font-normal text-texto-sec">· {objs} {objs === 1 ? 'objetivo' : 'objetivos'}</span></p>
                  <div className="mt-2 h-1.5 rounded-full bg-lavanda"><div className="h-1.5 rounded-full transition-all" style={{ width: `${pct ?? 0}%`, background: p.cor }} /></div>
                </div>
                <div className="hidden gap-1.5 sm:flex" aria-label="Faróis dos objetivos">
                  {([['verde', verde], ['amarelo', amarelo], ['vermelho', vermelho]] as const).map(([f, q]) => (
                    <span key={f} title={`${q} no ${f}`} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold"
                      style={{ background: COR_FAROL[f] + '1A', color: COR_FAROL[f] }}>
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: COR_FAROL[f] }} />{q}
                    </span>
                  ))}
                </div>
                <span className="w-12 text-right text-[15px] font-bold tabular-nums text-marinho">{pct == null ? '—' : `${pct}%`}</span>
              </li>
            ))}
          </ul>
        </Bloco>

        <Bloco titulo="Precisa da sua atenção">
          {!atencao.length && (
            <div className="flex flex-col items-center py-8 text-center text-sm text-texto-sec">
              <ClipboardCheck size={28} className="mb-2 text-farol-verde" />Tudo em dia. Nada atrasado, fora da meta ou esperando você.
            </div>
          )}
          <ul className="space-y-1">
            {atencao.slice(0, 6).map((a, i) => (
              <li key={i}>
                <Link to={a.rota} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-fundo">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px]" style={{ background: a.cor + '1F', color: a.cor }}>{a.icone}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold">{a.titulo}</span>
                    <span className="block truncate text-xs text-texto-sec">{a.texto}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Bloco>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px_320px]">
        <Bloco titulo="Ações concluídas × atrasadas">
          <div className="-mt-2 mb-4 flex gap-4 text-xs text-texto-sec">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-primary" />Concluídas</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#FFA8A8]" />Atrasadas</span>
          </div>
          <div className="flex h-44 items-end justify-between gap-3">
            {meses.map((m) => (
              <div key={m.mes} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-36 items-end gap-1">
                  <div title={`${m.concluidas} concluídas`} className="w-[18px] rounded-md bg-primary transition-all" style={{ height: `${Math.max(2, (100 * m.concluidas) / maxMes)}%` }} />
                  <div title={`${m.atrasadas} atrasadas`} className="w-[18px] rounded-md bg-[#FFA8A8] transition-all" style={{ height: `${Math.max(2, (100 * m.atrasadas) / maxMes)}%` }} />
                </div>
                <span className="text-xs font-medium text-texto-sec">{MESES[Number(m.mes.slice(5, 7)) - 1]}</span>
              </div>
            ))}
          </div>
        </Bloco>

        <Bloco titulo="Conclusão por setor">
          {!porSetor.length && <p className="text-sm text-texto-sec">Ligue planos e projetos a setores para comparar aqui.</p>}
          <ul className="space-y-4">
            {porSetor.map(({ s, pct }) => (
              <li key={s.id}>
                <button className="w-full text-left" onClick={() => setSetor(s.id)}>
                  <span className="mb-1.5 flex justify-between text-[13px]"><span className="truncate font-medium">{s.nome}</span><span className="font-semibold text-marinho">{pct}%</span></span>
                  <span className="block h-2 rounded-full bg-lavanda"><span className="block h-2 rounded-full" style={{ width: `${pct}%`, background: corPct(pct) }} /></span>
                </button>
              </li>
            ))}
          </ul>
        </Bloco>

        <Bloco titulo="Próximos prazos">
          {!prazos.length && <p className="text-sm text-texto-sec"><CalendarClock size={16} className="mr-1 inline" />Nenhuma ação com prazo pela frente.</p>}
          <ul className="space-y-3">
            {prazos.map((a) => (
              <li key={a.id}>
                <Link to={rotaDe(a.ini)} className="flex items-center gap-3 rounded-xl hover:bg-fundo">
                  <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[10px] bg-lavanda leading-none">
                    <span className="text-center"><span className="block text-[15px] font-bold text-primary">{a.fim!.slice(8, 10)}</span>
                      <span className="block text-[10px] font-semibold uppercase text-roxo">{MESES[Number(a.fim!.slice(5, 7)) - 1]}</span></span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold">{a.o_que}</span>
                    <span className="block truncate text-xs text-texto-sec">{n.setor(a.ini.setor_id)?.nome ?? a.ini.codigo} · {n.pessoa(a.responsavel_id).split(' ')[0]}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Bloco>
      </div>

      <RegistroRapidoNc aberto={novaNc} onFechar={() => setNovaNc(false)} />
    </div>
  );
}

function Numero({ icone, cor, rotulo, valor, detalhe, destaque, alerta, rota }: {
  icone: ReactNode; cor: string; rotulo: string; valor: ReactNode; detalhe: string; destaque?: string; alerta?: boolean; rota: string;
}) {
  return (
    <Link to={rota} className="group rounded-2xl border border-[#ECEEF5] bg-white p-5 shadow-[0_4px_16px_rgba(30,27,75,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(30,27,75,0.10)]">
      <span className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-[10px]" style={{ background: cor + '1F', color: cor }}>{icone}</span>
        <span className="text-[13px] font-medium text-texto-sec">{rotulo}</span>
      </span>
      <span className="mt-3.5 flex items-baseline gap-2">
        <span className={cx('text-3xl font-bold tabular-nums', alerta ? 'text-[#C92A2A]' : 'text-marinho')}>{valor}</span>
        {destaque && <span className="text-xs font-semibold text-[#E03131]">{destaque}</span>}
      </span>
      <span className="mt-1 flex items-center justify-between text-xs text-gray-400">
        {detalhe}<ArrowRight size={14} className="opacity-0 transition group-hover:opacity-100" />
      </span>
    </Link>
  );
}

function Bloco({ titulo, link, children }: { titulo: string; link?: { rotulo: string; rota: string }; children: ReactNode }) {
  return (
    <Cartao className="!rounded-2xl !border-[#ECEEF5] !p-6 shadow-[0_4px_16px_rgba(30,27,75,0.06)]">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-marinho">{titulo}</h2>
        {link && <Link to={link.rota} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">{link.rotulo}<ArrowRight size={14} /></Link>}
      </div>
      {children}
    </Cartao>
  );
}
