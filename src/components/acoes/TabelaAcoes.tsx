import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Maximize2, Plus, Search, Trash2 } from 'lucide-react';
import { DetalheTarefa } from './DetalheTarefa';
import { useEu } from '@/auth/AuthProvider';
import { useTabela, useFiltroSalvo } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { useExcluir } from '@/hooks/useExcluir';
import { Botao, Cartao, CampoLinha, Entrada, Selecao, Selo, useAviso } from '@/components/ui';
import { diasAtraso, hojeISO, statusPrazoAcao } from '@/domain/calc';
import { podeEditarAcao, podeEditarIniciativa } from '@/domain/permissions';
import { store } from '@/store';
import type { Acao, AcaoStatus, Iniciativa } from '@/types/db';

const STATUS: AcaoStatus[] = ['Não Iniciado', 'Em Andamento', 'Concluído', 'Cancelado'];
const PCTS = Array.from({ length: 11 }, (_, i) => String(i * 10));
const POR_PAGINA = 100;
const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/**
 * Ações com edição na linha: concluir num clique, % e status sincronizados.
 * `iniciativa` = só as ações dela (com "+ Nova ação"); sem ela, todas as do `escopo`.
 */
export function TabelaAcoes({ iniciativa, escopo = 'todas', chaveFiltro }: {
  iniciativa?: Iniciativa; escopo?: 'todas' | 'projetos' | 'planos'; chaveFiltro: string;
}) {
  const { eu } = useEu();
  const n = useNomes();
  const { erro } = useAviso();
  const excluir = useExcluir();
  const hoje = hojeISO();
  const { dados: inis } = useTabela('iniciativas');
  const { dados: todas } = useTabela('acoes', iniciativa ? { iniciativa_id: iniciativa.id } : undefined);
  const [f, setF] = useFiltroSalvo(`acoes:${chaveFiltro}`, { busca: '', status: '', prazo: '', responsavel: '', iniciativa: '', abertas: false });
  const [pagina, setPagina] = useState(0);
  const [aberta, setAberta] = useState<Acao | null>(null);

  const iniDe = useMemo(() => new Map(inis.map((i) => [i.id, i])), [inis]);
  const linhas = useMemo(() => {
    const b = normal(f.busca);
    return todas
      .filter((a) => {
        const i = iniDe.get(a.iniciativa_id);
        if (!i || (!iniciativa && (i.arquivado || (escopo === 'projetos' && i.tipo === 'plano') || (escopo === 'planos' && i.tipo !== 'plano')))) return false;
        const prazo = statusPrazoAcao(a, hoje);
        return (!b || normal(`${a.o_que} ${i.nome} ${n.pessoa(a.responsavel_id)}`).includes(b))
          && (!f.status || a.status === f.status) && (!f.prazo || prazo === f.prazo)
          && (!f.responsavel || a.responsavel_id === f.responsavel || a.apoio_id === f.responsavel)
          && (!f.iniciativa || a.iniciativa_id === f.iniciativa)
          && (!f.abertas || (a.status !== 'Concluído' && a.status !== 'Cancelado'));
      })
      .sort((a, z) => iniciativa ? a.ordem - z.ordem : (a.fim ?? '9999').localeCompare(z.fim ?? '9999'));
  }, [todas, iniDe, f, hoje, n, iniciativa, escopo]);
  const paginas = Math.max(1, Math.ceil(linhas.length / POR_PAGINA));
  const visiveis = linhas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);

  const salvar = (a: Acao, patch: Partial<Acao>) => store.atualizar('acoes', { id: a.id }, patch);
  /** % e status andam juntos: 100% conclui; abaixo de 100 tira de "Concluído"; > 0 inicia. */
  const salvarPct = (a: Acao, v: string) => {
    const pct = Number(v);
    const status: AcaoStatus = pct >= 100 ? 'Concluído' : a.status === 'Cancelado' ? 'Cancelado' : pct > 0 ? 'Em Andamento'
      : a.status === 'Concluído' ? 'Em Andamento' : a.status;
    return salvar(a, { pct_conclusao: pct, status });
  };
  const salvarStatus = (a: Acao, v: string) => {
    const status = v as AcaoStatus;
    const pct = status === 'Concluído' ? 100 : status === 'Não Iniciado' ? 0 : a.pct_conclusao >= 100 ? 90 : a.pct_conclusao;
    return salvar(a, { status, pct_conclusao: pct });
  };
  const concluir = (a: Acao, feito: boolean) =>
    (feito ? salvar(a, { status: 'Concluído', pct_conclusao: 100 }) : salvar(a, { status: 'Em Andamento', pct_conclusao: 90 }))
      .catch((e) => erro((e as Error).message));

  async function novaAcao() {
    if (!iniciativa) return;
    try {
      await store.inserir('acoes', {
        iniciativa_id: iniciativa.id, o_que: iniciativa.tipo === 'plano' ? 'Nova tarefa' : 'Nova ação', responsavel_id: iniciativa.responsavel_id,
        inicio: hoje, fim: iniciativa.fim && iniciativa.fim >= hoje ? iniciativa.fim : null, ordem: todas.length,
      });
    } catch (e) { erro((e as Error).message); }
  }

  const opcoesPessoas = [{ valor: '', rotulo: '—' }, ...n.usuarios.map((u) => ({ valor: u.id, rotulo: u.nome }))];
  const podeCriar = iniciativa && podeEditarIniciativa(eu, iniciativa);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
          <Entrada className="!w-56 pl-8" placeholder="Buscar ação" value={f.busca} onChange={(e) => { setF({ ...f, busca: e.target.value }); setPagina(0); }} />
        </div>
        <Selecao className="!w-auto" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="">Todos os status</option>{STATUS.map((s) => <option key={s}>{s}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })}>
          <option value="">Todos os prazos</option><option>Dentro Previsto</option><option>Fora Previsto</option>
        </Selecao>
        <Selecao className="!w-auto" value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })}>
          <option value="">Todas as pessoas</option>{n.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Selecao>
        {!iniciativa && (
          <Selecao className="!w-auto max-w-64" value={f.iniciativa} onChange={(e) => setF({ ...f, iniciativa: e.target.value })}>
            <option value="">{escopo === 'projetos' ? 'Todos os projetos' : escopo === 'planos' ? 'Todos os planos' : 'Todos os planos e projetos'}</option>
            {inis.filter((i) => !i.arquivado && (escopo === 'todas' || (escopo === 'planos') === (i.tipo === 'plano'))).map((i) => <option key={i.id} value={i.id}>{i.codigo} · {i.nome}</option>)}
          </Selecao>
        )}
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={f.abertas} onChange={(e) => setF({ ...f, abertas: e.target.checked })} /> Só em aberto</label>
        {podeCriar && <Botao className="ml-auto" onClick={novaAcao}><Plus size={16} /> Nova ação</Botao>}
      </div>
      <Cartao className="overflow-x-auto p-0">
        <table className="w-full min-w-[1320px] text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr>
              <th className="w-10 p-3" title="Concluir">✓</th><th className="p-3">Ação</th>
              {!iniciativa && <th className="p-3">Plano / projeto</th>}
              <th className="p-3">Responsável</th><th className="p-3">Início</th><th className="p-3">Fim</th>
              <th className="w-24 p-3">%</th><th className="p-3">Status</th><th className="p-3">Prazo</th>
              {iniciativa && <th className="w-10 p-3" />}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((a) => {
              const i = iniDe.get(a.iniciativa_id)!;
              const pode = podeEditarAcao(eu, a, i);
              const plena = podeEditarIniciativa(eu, i);
              const prazo = statusPrazoAcao(a, hoje);
              const atraso = diasAtraso(a, hoje);
              return (
                <tr key={a.id} className={`border-t border-borda hover:bg-fundo ${a.status === 'Cancelado' ? 'opacity-50' : ''}`}>
                  <td className="p-3"><input type="checkbox" aria-label="Concluir" disabled={!pode || a.status === 'Cancelado'} checked={a.status === 'Concluído'} onChange={(e) => concluir(a, e.target.checked)} /></td>
                  <td className="min-w-56 p-2"><div className="flex items-center gap-1"><button title="Abrir 5W2H" onClick={() => setAberta(a)} className="shrink-0 text-texto-sec hover:text-primary"><Maximize2 size={13} /></button><CampoLinha valor={a.o_que} desabilitado={!plena} salvar={(v) => salvar(a, { o_que: v.trim() || a.o_que })} className={a.status === 'Concluído' ? 'line-through text-texto-sec' : ''} /></div></td>
                  {!iniciativa && <td className="min-w-52 p-3 text-texto-sec"><Link className="hover:text-primary" to={`/${i.tipo === 'plano' ? 'planos' : 'projetos'}/${i.id}`}>{i.codigo} · {i.nome}</Link></td>}
                  <td className="min-w-40 p-2"><CampoLinha tipo="select" valor={a.responsavel_id ?? ''} desabilitado={!plena} opcoes={opcoesPessoas} salvar={(v) => salvar(a, { responsavel_id: v || null })} /></td>
                  <td className="p-2"><CampoLinha tipo="date" valor={a.inicio} desabilitado={!pode} salvar={(v) => salvar(a, { inicio: v || null })} /></td>
                  <td className="p-2"><CampoLinha tipo="date" valor={a.fim} desabilitado={!pode} salvar={(v) => salvar(a, { fim: v || null })} /></td>
                  <td className="min-w-[92px] p-2"><CampoLinha tipo="select" valor={String(a.pct_conclusao)} desabilitado={!pode} opcoes={PCTS.map((p) => ({ valor: p, rotulo: `${p}%` }))} salvar={(v) => salvarPct(a, v)} /></td>
                  <td className="min-w-[160px] p-2"><CampoLinha tipo="select" valor={a.status} desabilitado={!pode} opcoes={STATUS.map((s) => ({ valor: s, rotulo: s }))} salvar={(v) => salvarStatus(a, v)} /></td>
                  <td className="p-3 whitespace-nowrap"><Selo texto={prazo} />{atraso > 0 && <span className="ml-1 text-xs text-farol-vermelho">{atraso}d</span>}</td>
                  {iniciativa && <td className="p-3">{plena && <button title="Excluir ação" className="text-texto-sec hover:text-farol-vermelho" onClick={() => excluir('acoes', { id: a.id }, 'Ação')}><Trash2 size={15} /></button>}</td>}
                </tr>
              );
            })}
            {!visiveis.length && <tr><td colSpan={10} className="p-8 text-center text-texto-sec">{todas.length ? 'Nenhuma ação com esses filtros.' : 'Nenhuma ação ainda.'}</td></tr>}
          </tbody>
        </table>
      </Cartao>
      <div className="mt-2 flex items-center justify-between text-xs text-texto-sec">
        <span>{linhas.length} ação(ões)</span>
        {paginas > 1 && <span className="flex items-center gap-2">
          <Botao variante="secundario" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anterior</Botao>
          {pagina + 1} de {paginas}
          <Botao variante="secundario" disabled={pagina >= paginas - 1} onClick={() => setPagina(pagina + 1)}>Próxima</Botao>
        </span>}
      </div>
      <DetalheTarefa acao={aberta} iniciativa={aberta ? iniDe.get(aberta.iniciativa_id) : undefined} onFechar={() => setAberta(null)} />
    </>
  );
}
