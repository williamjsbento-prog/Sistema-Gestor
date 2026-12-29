import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertOctagon, AlertTriangle, CheckCircle2, Clock, Plus, Search, ShieldAlert } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela, useFiltroSalvo } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, CabecalhoPagina, Cartao, Entrada, Selecao, cx } from '@/components/ui';
import { GRAVIDADE_NC, ORIGEM_NC, STATUS_NC, codigoNc, ncAtiva, ncVencida, resumoNc } from '@/domain/naoConformidades';
import { podeRegistrarNc } from '@/domain/permissions';
import { hojeISO } from '@/domain/calc';
import { fmtData, fmtMoeda } from '@/lib/format';
import { SeloStatus } from '@/pages/documentos/ListaDocumentos';
import type { GravidadeNc, StatusNc } from '@/types/db';
import { RegistroRapidoNc } from './RegistroRapidoNc';

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function ListaNc() {
  const { eu } = useEu();
  const n = useNomes();
  const { dados: ncs } = useTabela('nao_conformidades');
  const [f, setF] = useFiltroSalvo('nc', { busca: '', status: 'ativas', setor: '', gravidade: '' });
  const [novo, setNovo] = useState(false);
  const hoje = hojeISO();
  const r = useMemo(() => resumoNc(ncs, hoje), [ncs, hoje]);

  const linhas = useMemo(() => ncs
    .filter((x) => (f.status === 'ativas' ? ncAtiva(x) : f.status === 'minhas' ? x.responsavel_id === eu.id && ncAtiva(x) : !f.status || x.status === f.status)
      && (!f.setor || x.setor_id === f.setor) && (!f.gravidade || x.gravidade === f.gravidade)
      && (!f.busca || normal(`${codigoNc(x)} ${x.descricao} ${x.local ?? ''}`).includes(normal(f.busca))))
    .sort((a, b) => (b.ano - a.ano) || (b.numero - a.numero)), [ncs, f, eu.id]);

  // Por setor: só NCs ativas, para enxergar onde está o problema hoje.
  const porSetor = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of ncs.filter(ncAtiva)) m.set(x.setor_id ?? '', (m.get(x.setor_id ?? '') ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [ncs]);
  const maxSetor = Math.max(1, ...porSetor.map(([, v]) => v));

  return (
    <>
      <CabecalhoPagina titulo="Não Conformidades" subtitulo="Registre em menos de 5 minutos. Depois, trate a causa e confirme a eficácia."
        acao={podeRegistrarNc(eu) && <Botao onClick={() => setNovo(true)}><Plus size={16} /> Registrar NC</Botao>} />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Indicador icone={<ShieldAlert size={18} />} cor="#3B5BDB" valor={String(r.abertas)} rotulo="Em aberto" />
        <Indicador icone={<AlertTriangle size={18} />} cor="#E03131" valor={String(r.vencidas)} rotulo="Vencidas" />
        <Indicador icone={<AlertOctagon size={18} />} cor="#C2255C" valor={String(r.altas)} rotulo="Gravidade alta em aberto" />
        <Indicador icone={<Clock size={18} />} cor="#7048E8" valor={r.tempoMedio == null ? '—' : `${r.tempoMedio} d`} rotulo="Tempo médio até encerrar" />
        <Indicador icone={<CheckCircle2 size={18} />} cor="#2F9E44" valor={r.eficacia == null ? '—' : `${r.eficacia}%`} rotulo="Ações eficazes" />
      </div>

      {porSetor.length > 0 && (
        <Cartao className="mb-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">Onde estão as NCs em aberto</h2>
            {r.custo > 0 && <span className="text-xs text-texto-sec">Custo registrado da não qualidade: <b>{fmtMoeda(r.custo)}</b></span>}
          </div>
          <ul className="space-y-2">
            {porSetor.map(([setor, qtd]) => (
              <li key={setor} className="grid grid-cols-[minmax(0,12rem)_1fr_2rem] items-center gap-3 text-sm">
                <button className="truncate text-left hover:text-primary" onClick={() => setF({ ...f, setor, status: 'ativas' })}>{n.setor(setor || null)?.nome ?? 'Sem setor'}</button>
                <span className="h-2 rounded-full bg-lavanda"><span className="block h-2 rounded-full bg-primary" style={{ width: `${(100 * qtd) / maxSetor}%` }} /></span>
                <span className="text-right tabular-nums">{qtd}</span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
          <Entrada className="!w-64 pl-8" placeholder="Buscar por número ou descrição" value={f.busca} onChange={(e) => setF({ ...f, busca: e.target.value })} />
        </div>
        <Selecao className="!w-auto" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="ativas">Em aberto</option><option value="minhas">Sob minha responsabilidade</option><option value="">Todas</option>
          {(Object.keys(STATUS_NC) as StatusNc[]).map((s) => <option key={s} value={s}>{STATUS_NC[s].rotulo}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.gravidade} onChange={(e) => setF({ ...f, gravidade: e.target.value })}>
          <option value="">Toda gravidade</option>{(Object.keys(GRAVIDADE_NC) as GravidadeNc[]).map((g) => <option key={g} value={g}>{GRAVIDADE_NC[g].rotulo}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
      </div>

      <Cartao className="overflow-x-auto p-0">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr><th className="p-3">Número</th><th className="p-3">O que aconteceu</th><th className="p-3">Gravidade</th><th className="p-3">Setor</th>
              <th className="p-3">Responsável</th><th className="p-3">Prazo</th><th className="p-3">Situação</th></tr>
          </thead>
          <tbody>
            {linhas.map((x) => {
              const venc = ncVencida(x, hoje);
              return (
                <tr key={x.id} className="border-t border-borda hover:bg-fundo">
                  <td className="whitespace-nowrap p-3 font-mono text-xs"><Link to={`/nao-conformidades/${x.id}`} className="hover:text-primary">{codigoNc(x)}</Link></td>
                  <td className="max-w-md p-3">
                    <Link to={`/nao-conformidades/${x.id}`} className="line-clamp-2 font-medium hover:text-primary">{x.descricao}</Link>
                    <span className="text-xs text-texto-sec">{ORIGEM_NC[x.origem]} · {fmtData(x.data_ocorrencia)}</span>
                  </td>
                  <td className="p-3"><SeloStatus nome={GRAVIDADE_NC[x.gravidade].rotulo} cor={GRAVIDADE_NC[x.gravidade].cor} /></td>
                  <td className="p-3">{n.setor(x.setor_id)?.nome ?? '—'}</td>
                  <td className="p-3">{x.responsavel_id ? n.pessoa(x.responsavel_id) : <span className="text-amber-700">Definir</span>}</td>
                  <td className={cx('whitespace-nowrap p-3', venc && 'font-semibold text-red-700')}>{x.prazo ? fmtData(x.prazo) : '—'}{venc && ' · vencida'}</td>
                  <td className="p-3"><SeloStatus nome={STATUS_NC[x.status].rotulo} cor={STATUS_NC[x.status].cor} /></td>
                </tr>
              );
            })}
            {!linhas.length && (
              <tr><td colSpan={7} className="p-10 text-center text-texto-sec">
                <ShieldAlert className="mx-auto mb-2 text-borda" size={32} />
                {ncs.length ? 'Nenhuma NC com esses filtros.' : 'Nenhuma não conformidade registrada. Quando algo sair do padrão, registre aqui em poucos cliques.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </Cartao>

      <RegistroRapidoNc aberto={novo} onFechar={() => setNovo(false)} />
    </>
  );
}

const Indicador = ({ icone, cor, valor, rotulo }: { icone: React.ReactNode; cor: string; valor: string; rotulo: string }) => (
  <Cartao className="flex items-center gap-3">
    <span className="rounded-lg p-2" style={{ background: cor + '1A', color: cor }}>{icone}</span>
    <div><p className="text-2xl font-semibold tabular-nums leading-none">{valor}</p><p className="mt-1 text-xs text-texto-sec">{rotulo}</p></div>
  </Cartao>
);
