import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Fish, HelpCircle, Search, Sparkles, Workflow } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela, useFiltroSalvo } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, CabecalhoPagina, Campo, Cartao, Entrada, Modal, Selecao, useAviso } from '@/components/ui';
import { FERRAMENTAS, cincoPorquesVazio, ishikawaVazio, processoVazio, type TipoFerramenta } from '@/domain/ferramentas';
import { podeCriarFerramenta } from '@/domain/permissions';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';

export const ICONE_FERRAMENTA: Record<TipoFerramenta, typeof Fish> = { ishikawa: Fish, cinco_porques: HelpCircle, processo: Workflow };
const COR: Record<TipoFerramenta, string> = { ishikawa: '#3B5BDB', cinco_porques: '#7048E8', processo: '#0C8599' };
const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Estúdio Kaizen: as ferramentas da qualidade da empresa num só lugar. */
export function EstudioKaizen() {
  const { eu } = useEu();
  const n = useNomes();
  const navegar = useNavigate();
  const { erro } = useAviso();
  const { dados: ferramentas } = useTabela('ferramentas');
  const { dados: kpis } = useTabela('kpis');
  const [f, setF] = useFiltroSalvo('kaizen', { busca: '', tipo: '', setor: '' });
  const [nova, setNova] = useState<{ tipo: TipoFerramenta; titulo: string; setor_id: string; kpi_id: string } | null>(null);

  const lista = useMemo(() => ferramentas
    .filter((x) => (!f.tipo || x.tipo === f.tipo) && (!f.setor || x.setor_id === f.setor) && (!f.busca || normal(x.titulo).includes(normal(f.busca))))
    .sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em)), [ferramentas, f]);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!nova) return;
    const dados = nova.tipo === 'ishikawa' ? ishikawaVazio(nova.titulo) : nova.tipo === 'cinco_porques' ? cincoPorquesVazio(nova.titulo) : processoVazio();
    try {
      const r = await store.inserir('ferramentas', {
        tipo: nova.tipo, titulo: nova.titulo.trim(), setor_id: nova.setor_id || null, kpi_id: nova.kpi_id || null,
        responsavel_id: eu.id, dados: dados as unknown as Record<string, unknown>,
      });
      navegar(`/kaizen/${r.id}`);
    } catch (e2) { erro(textoErro(e2)); }
  }

  return (
    <>
      <CabecalhoPagina titulo="Estúdio Kaizen" subtitulo="Ferramentas da qualidade para achar a causa, desenhar o processo e virar plano de ação." />
      <div className="mb-6 grid gap-3 md:grid-cols-3">
        {(Object.keys(FERRAMENTAS) as TipoFerramenta[]).map((t) => {
          const Icone = ICONE_FERRAMENTA[t];
          return (
            <Cartao key={t} className="flex flex-col">
              <div className="mb-2 flex items-center gap-2">
                <span className="rounded-lg p-2 text-white" style={{ background: COR[t] }}><Icone size={18} /></span>
                <h2 className="font-semibold">{FERRAMENTAS[t].nome}</h2>
              </div>
              <p className="text-sm">{FERRAMENTAS[t].resumo}</p>
              <p className="mt-1 flex-1 text-xs text-texto-sec">{FERRAMENTAS[t].quando}</p>
              <div className="mt-3 flex items-center gap-2">
                {podeCriarFerramenta(eu) && <Botao variante="secundario" onClick={() => setNova({ tipo: t, titulo: '', setor_id: eu.setor_id ?? '', kpi_id: '' })}>Nova análise</Botao>}
                <span title="Em breve: descreva o problema ou o processo e a IA monta o primeiro rascunho" className="inline-flex cursor-help items-center gap-1 rounded-full bg-lavanda px-2 py-1 text-xs text-roxo">
                  <Sparkles size={12} /> Com IA · em breve
                </span>
              </div>
            </Cartao>
          );
        })}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
          <Entrada className="!w-60 pl-8" placeholder="Buscar análise" value={f.busca} onChange={(e) => setF({ ...f, busca: e.target.value })} />
        </div>
        <Selecao className="!w-auto" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
          <option value="">Todas as ferramentas</option>{(Object.keys(FERRAMENTAS) as TipoFerramenta[]).map((t) => <option key={t} value={t}>{FERRAMENTAS[t].nome}</option>)}
        </Selecao>
        <Selecao className="!w-auto" value={f.setor} onChange={(e) => setF({ ...f, setor: e.target.value })}>
          <option value="">Todos os setores</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
      </div>
      <Cartao className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr><th className="p-3">Análise</th><th className="p-3">Ferramenta</th><th className="p-3">Setor</th><th className="p-3">KPI</th><th className="p-3">Plano gerado</th><th className="p-3">Atualizada</th></tr>
          </thead>
          <tbody>
            {lista.map((x) => {
              const Icone = ICONE_FERRAMENTA[x.tipo];
              return (
                <tr key={x.id} className="border-t border-borda hover:bg-fundo">
                  <td className="p-3 font-medium"><Link to={`/kaizen/${x.id}`} className="hover:text-primary">{x.titulo}</Link></td>
                  <td className="p-3"><span className="flex items-center gap-1.5 text-texto-sec"><Icone size={14} style={{ color: COR[x.tipo] }} />{FERRAMENTAS[x.tipo].nome}</span></td>
                  <td className="p-3">{n.setor(x.setor_id)?.nome ?? '—'}</td>
                  <td className="p-3">{kpis.find((k) => k.id === x.kpi_id)?.nome ?? '—'}</td>
                  <td className="p-3">{x.iniciativa_id ? <Link to={`/planos/${x.iniciativa_id}`} className="text-primary hover:underline">Abrir plano</Link> : '—'}</td>
                  <td className="p-3 text-texto-sec">{fmtData(x.atualizado_em.slice(0, 10))}</td>
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={6} className="p-8 text-center text-texto-sec">Nenhuma análise ainda. Comece por uma das ferramentas acima.</td></tr>}
          </tbody>
        </table>
      </Cartao>

      <Modal titulo={nova ? `Nova análise · ${FERRAMENTAS[nova.tipo].nome}` : ''} aberto={!!nova} onFechar={() => setNova(null)}>
        {nova && (
          <form onSubmit={criar} className="space-y-4">
            <Campo rotulo={nova.tipo === 'processo' ? 'Nome do processo' : 'Qual é o problema?'} obrigatorio>
              <Entrada autoFocus required maxLength={200} value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })}
                placeholder={nova.tipo === 'processo' ? 'Ex.: Atendimento de pedidos' : 'Ex.: Entregas atrasadas no mês de março'} />
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Setor">
                <Selecao value={nova.setor_id} onChange={(e) => setNova({ ...nova, setor_id: e.target.value })}>
                  <option value="">Sem setor</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </Selecao>
              </Campo>
              <Campo rotulo="KPI afetado (opcional)">
                <Selecao value={nova.kpi_id} onChange={(e) => setNova({ ...nova, kpi_id: e.target.value })}>
                  <option value="">—</option>{kpis.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
                </Selecao>
              </Campo>
            </div>
            <div className="flex justify-end gap-2"><Botao type="button" variante="secundario" onClick={() => setNova(null)}>Cancelar</Botao><Botao type="submit">Criar e abrir</Botao></div>
          </form>
        )}
      </Modal>
    </>
  );
}
