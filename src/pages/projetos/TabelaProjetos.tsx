import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, ArchiveRestore, Download, Pencil, Search } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useFiltroSalvo } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { BarraProgresso, Botao, Cartao, Entrada, Selecao, Selo, useAviso } from '@/components/ui';
import { ETAPAS } from '@/domain/projetos';
import { podeEditarIniciativa } from '@/domain/permissions';
import { exportarExcel } from '@/lib/excel';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import type { Iniciativa } from '@/types/db';
import { textoErro, useProjetos, type LinhaProjeto, rotaDe, useModulo } from './dados';

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function TabelaProjetos({ onEditar }: { onEditar: (p: Iniciativa) => void }) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro, salvo } = useAviso();
  const cfg = useModulo();
  const [f, setF] = useFiltroSalvo(`${cfg.tipo}:tabela`, {
    busca: '', setor: '', responsavel: '', etapa: '', prazo: '', prioridade: '', objetivo: '', agrupar: '', arquivados: false, report: false,
  });
  const { linhas: todas } = useProjetos({ incluirArquivados: f.arquivados });
  const [ordem, setOrdem] = useState<{ col: string; asc: boolean }>({ col: 'codigo', asc: true });

  const linhas = useMemo(() => {
    const b = normal(f.busca);
    const filtradas = todas.filter(({ p, r, objetivos }) =>
      (!b || normal(`${p.codigo} ${p.nome} ${n.pessoa(p.responsavel_id)}`).includes(b))
      && (!f.setor || p.setor_id === f.setor) && (!f.responsavel || p.responsavel_id === f.responsavel || p.apoio_id === f.responsavel)
      && (!f.etapa || r.etapa === f.etapa) && (!f.prazo || r.prazo === f.prazo) && (!f.prioridade || p.prioridade === f.prioridade)
      && (!f.objetivo || objetivos.includes(f.objetivo)) && (!f.report || p.report_gestao) && (f.arquivados ? p.arquivado : true));
    const chave = (l: LinhaProjeto): string | number => ({
      codigo: l.p.codigo, nome: l.p.nome, pct: l.r.pct, fim: l.r.fim ?? '9999', inicio: l.r.inicio ?? '9999',
    } as Record<string, string | number>)[ordem.col] ?? l.p.codigo;
    return [...filtradas].sort((a, z) => {
      const x = chave(a), y = chave(z);
      const c = typeof x === 'number' ? x - (y as number) : String(x).localeCompare(String(y), 'pt-BR', { numeric: true });
      return ordem.asc ? c : -c;
    });
  }, [todas, f, n, ordem]);

  const grupos = useMemo(() => {
    if (!f.agrupar) return [{ nome: '', itens: linhas }];
    const nomeDe = (l: LinhaProjeto) => f.agrupar === 'setor' ? n.setor(l.p.setor_id)?.nome ?? 'Sem setor'
      : f.agrupar === 'responsavel' ? n.pessoa(l.p.responsavel_id) : f.agrupar === 'etapa' ? l.r.etapa : l.p.prioridade;
    const m = new Map<string, LinhaProjeto[]>();
    for (const l of linhas) m.set(nomeDe(l), [...(m.get(nomeDe(l)) ?? []), l]);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([nome, itens]) => ({ nome, itens }));
  }, [linhas, f.agrupar, n]);

  async function arquivar(p: Iniciativa) {
    try { await store.atualizar('iniciativas', { id: p.id }, { arquivado: !p.arquivado }); salvo(); }
    catch (e) { erro(textoErro(e)); }
  }

  const exportar = () => exportarExcel(`${cfg.singular}s.xlsx`,
    ['Código', cfg.singular === 'plano' ? 'Plano' : 'Projeto', 'Setor', 'Responsável', 'Apoio', 'Início', 'Término', '% conclusão', 'Etapa', 'Prazo', 'Prioridade', 'Quadrante', 'Ações', 'Atrasadas', 'Objetivos estratégicos', 'Objetivo do projeto', 'Resultado esperado'],
    linhas.map(({ p, r, m, objetivos }) => [p.codigo, p.nome, n.setor(p.setor_id)?.nome ?? '', n.pessoa(p.responsavel_id), p.apoio_id ? n.pessoa(p.apoio_id) : '',
      fmtData(r.inicio), fmtData(r.fim), r.pct, r.etapa, r.prazo, p.prioridade, m?.quadrante ?? '', r.nAcoes, r.atrasadas,
      objetivos.map(n.objetivo).join('; '), p.objetivo_problema ?? '', p.resultado_esperado ?? '']))
    .catch((e) => erro(textoErro(e)));

  const Th = ({ col, children, className = "" }: { col?: string; children?: React.ReactNode; className?: string }) => (
    <th className={`p-3 ${className}`}>
      {col ? <button className="font-medium hover:text-texto" onClick={() => setOrdem({ col, asc: ordem.col === col ? !ordem.asc : true })}>
        {children}{ordem.col === col ? (ordem.asc ? ' ↑' : ' ↓') : ''}</button> : children}
    </th>
  );
  const sel = (campo: keyof typeof f, rotulo: string, opcoes: { v: string; r: string }[]) => (
    <Selecao className="!w-auto" aria-label={rotulo} value={String(f[campo])} onChange={(e) => setF({ ...f, [campo]: e.target.value })}>
      <option value="">{rotulo}</option>{opcoes.map((o) => <option key={o.v} value={o.v}>{o.r}</option>)}
    </Selecao>
  );

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
          <Entrada className="!w-56 pl-8" placeholder={`Buscar ${cfg.singular} ou pessoa`} value={f.busca} onChange={(e) => setF({ ...f, busca: e.target.value })} />
        </div>
        {sel('setor', 'Todos os setores', n.setores.map((s) => ({ v: s.id, r: s.nome })))}
        {sel('responsavel', 'Todas as pessoas', n.usuarios.map((u) => ({ v: u.id, r: u.nome })))}
        {sel('etapa', 'Todas as etapas', ETAPAS.map((e) => ({ v: e, r: e })))}
        {sel('prazo', 'Todos os prazos', ['Atrasado', 'Atenção', 'No prazo', 'Concluído', 'Sem data'].map((e) => ({ v: e, r: e })))}
        {sel('prioridade', 'Todas as prioridades', ['Alta', 'Média', 'Baixa'].map((e) => ({ v: e, r: e })))}
        {sel('objetivo', 'Todos os objetivos', n.objetivos.map((o) => ({ v: o.id, r: o.titulo })))}
        {sel('agrupar', 'Sem agrupar', [{ v: 'setor', r: 'Agrupar por setor' }, { v: 'responsavel', r: 'Agrupar por responsável' }, { v: 'etapa', r: 'Agrupar por etapa' }, { v: 'prioridade', r: 'Agrupar por prioridade' }])}
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={f.report} onChange={(e) => setF({ ...f, report: e.target.checked })} /> Report</label>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={f.arquivados} onChange={(e) => setF({ ...f, arquivados: e.target.checked })} /> Só arquivados</label>
        <Botao variante="secundario" className="ml-auto" onClick={exportar}><Download size={15} /> Excel</Botao>
      </div>
      <Cartao className="overflow-x-auto p-0">
        <table className="w-full min-w-[1150px] text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr>
              <Th col="codigo">ID</Th><Th col="nome">{cfg.singular === 'plano' ? 'Plano' : 'Projeto'}</Th><Th>Setor</Th><Th>Responsável</Th>
              <Th col="pct" className="w-40">% conclusão</Th><Th>Etapa</Th><Th>Prazo</Th><Th col="inicio">Início</Th><Th col="fim">Término</Th>
              <Th>Prioridade</Th><Th>Objetivos</Th><Th>{cfg.tarefas}</Th><Th className="w-20" />
            </tr>
          </thead>
          <tbody>
            {grupos.map((g) => (
              <Fragment key={g.nome}>
                {g.nome && <tr className="border-t border-borda bg-lavanda/50"><td colSpan={13} className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-marinho">{g.nome} · {g.itens.length}</td></tr>}
                {g.itens.map(({ p, r, objetivos }) => {
                  const pode = podeEditarIniciativa(eu, p);
                  return (
                    <tr key={p.id} className="border-t border-borda hover:bg-fundo">
                      <td className="whitespace-nowrap p-3 text-texto-sec">{p.codigo}</td>
                      <td className="p-3 font-medium">
                        <Link className="hover:text-primary" to={rotaDe(p)}>{p.nome}</Link>
                        {p.status_manual === 'rascunho' && <span className="ml-2 text-xs text-texto-sec">(rascunho)</span>}
                      </td>
                      <td className="p-3">{n.setor(p.setor_id)?.nome ?? '—'}</td>
                      <td className="p-3">{n.pessoa(p.responsavel_id)}</td>
                      <td className="p-3"><BarraProgresso pct={r.pct} /></td>
                      <td className="p-3"><Selo texto={r.etapa} /></td>
                      <td className="p-3"><Selo texto={r.prazo} /></td>
                      <td className="p-3">{fmtData(r.inicio)}</td>
                      <td className="p-3">{fmtData(r.fim)}</td>
                      <td className="p-3"><Selo texto={p.prioridade} /></td>
                      <td className="whitespace-nowrap p-3 text-xs text-texto-sec" title={objetivos.map(n.objetivo).join('\n')}>
                        {objetivos.length ? `${objetivos.length} objetivo${objetivos.length > 1 ? 's' : ''}` : '—'}
                      </td>
                      <td className="p-3">{r.concluidas}/{r.nAcoes}{r.atrasadas > 0 && <span className="ml-1 text-farol-vermelho">({r.atrasadas} atr.)</span>}</td>
                      <td className="p-3">
                        {pode && <div className="flex gap-1">
                          <button title="Editar" className="rounded p-1 text-texto-sec hover:bg-lavanda hover:text-primary" onClick={() => onEditar(p)}><Pencil size={15} /></button>
                          <button title={p.arquivado ? 'Desarquivar' : 'Arquivar'} className="rounded p-1 text-texto-sec hover:bg-lavanda hover:text-primary" onClick={() => arquivar(p)}>
                            {p.arquivado ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                          </button>
                        </div>}
                      </td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
            {!linhas.length && <tr><td colSpan={13} className="p-8 text-center text-texto-sec">Nenhum {cfg.singular} com esses filtros.</td></tr>}
          </tbody>
        </table>
      </Cartao>
      <p className="mt-2 text-xs text-texto-sec">{linhas.length} {cfg.singular}(s)</p>
    </>
  );
}
