import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronDown, ChevronRight, GraduationCap, Plus, Search, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { Abas, Avatar, Botao, CabecalhoPagina, Campo, Cartao, Entrada, Modal, Selecao, TelaVazia, Texto, cx, useAviso } from '@/components/ui';
import { hojeISO } from '@/domain/calc';
import {
  NOME_CONTRATO, NOME_ESCOLARIDADE, NOME_SITUACAO, NOME_TIPO_LEMBRETE, arvorePorGestor, eventos, perfilEscolar, tempoDeCasa,
  type Evento, type NoPessoa,
} from '@/domain/rh';
import { NOME_PERFIL } from '@/domain/permissions';
import { fmtData, fmtMoeda, MESES_LONGOS } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { RhCargo, RhColaborador, RhLembrete } from '@/types/db';
import { useRh } from './acesso';
import { Ficha, FormColaborador } from './Ficha';

type Aba = 'pessoas' | 'organograma' | 'cargos' | 'calendario' | 'config';

/** Gestão de Pessoas: cadastro, cargos, organograma, salários, feedbacks e calendário. */
export function RH() {
  const { eu } = useEu();
  const rh = useRh();
  const [params, setParams] = useSearchParams();
  const aba = (params.get('aba') as Aba) || 'pessoas';
  const pessoa = params.get('pessoa');
  const ir = (p: Record<string, string | null>) => {
    const n = new URLSearchParams(params);
    for (const [k, v] of Object.entries(p)) { if (v == null) n.delete(k); else n.set(k, v); }
    setParams(n, { replace: true });
  };
  if (rh.carregando) return null;
  if (!rh.acesso) {
    return (
      <>
        <CabecalhoPagina titulo="Gestão de Pessoas" />
        <TelaVazia icone={<Users size={28} />} titulo="Área do RH e dos gestores"
          texto="Seus dados, seus feedbacks e seu histórico salarial ficam em Meu espaço › Meu RH." />
      </>
    );
  }
  const colab = pessoa ? rh.colaboradores.find((c) => c.id === pessoa) : null;
  if (colab) return <Ficha c={colab} voltar={() => ir({ pessoa: null })} />;

  const abas: { id: Aba; rotulo: string }[] = [
    { id: 'pessoas', rotulo: rh.ehRh ? 'Pessoas' : 'Minha equipe' },
    { id: 'organograma', rotulo: 'Organograma' },
    { id: 'calendario', rotulo: 'Calendário' },
    ...(rh.ehRh ? [{ id: 'cargos' as Aba, rotulo: 'Cargos' }] : []),
    ...(eu.perfil === 'admin' ? [{ id: 'config' as Aba, rotulo: 'Quem é o RH' }] : []),
  ];
  return (
    <>
      <CabecalhoPagina titulo="Gestão de Pessoas" subtitulo={<span className="inline-flex items-center gap-1"><ShieldCheck size={14} /> Seu acesso: {rh.nivel}</span>} />
      <Abas abas={abas} ativa={aba} onChange={(a) => ir({ aba: a })} />
      {aba === 'pessoas' && <Pessoas abrir={(id) => ir({ pessoa: id })} />}
      {aba === 'organograma' && <OrganogramaRh abrir={(id) => ir({ pessoa: id })} />}
      {aba === 'calendario' && <Calendario />}
      {aba === 'cargos' && rh.ehRh && <Cargos />}
      {aba === 'config' && eu.perfil === 'admin' && <QuemERh />}
    </>
  );
}

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const COR_SITUACAO: Record<RhColaborador['situacao'], string> = {
  ativo: 'bg-green-100 text-green-800', ferias: 'bg-blue-100 text-blue-800', afastado: 'bg-amber-100 text-amber-800', desligado: 'bg-gray-100 text-gray-600',
};
export const SelSituacao = ({ s }: { s: RhColaborador['situacao'] }) => <span className={cx('rounded-full px-2 py-0.5 text-xs font-medium', COR_SITUACAO[s])}>{NOME_SITUACAO[s]}</span>;

function Pessoas({ abrir }: { abrir: (id: string) => void }) {
  const rh = useRh();
  const { dados: cargos } = useTabela('rh_cargos');
  const { dados: setores } = useTabela('setores');
  const { dados: salarios } = useTabela('rh_salarios');
  const [busca, setBusca] = useState('');
  const [verDesligados, setVerDesligados] = useState(false);
  const [novo, setNovo] = useState(false);
  const hoje = hojeISO();
  const equipe = rh.colaboradores.filter((c) => c.id !== rh.meu?.id || rh.ehRh);
  const lista = equipe
    .filter((c) => verDesligados || c.situacao !== 'desligado')
    .filter((c) => !busca || normal(`${c.nome} ${cargos.find((x) => x.id === c.cargo_id)?.nome ?? ''}`).includes(normal(busca)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const ativos = equipe.filter((c) => c.situacao !== 'desligado');
  const esc = perfilEscolar(equipe);
  const folha = rh.ehRh ? ativos.reduce((s, c) => {
    const v = salarios.filter((x) => x.colaborador_id === c.id && x.vigencia <= hoje).sort((a, b) => b.vigencia.localeCompare(a.vigencia))[0];
    return s + Number(v?.valor ?? 0);
  }, 0) : null;

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <Indicador rotulo="Pessoas ativas" valor={String(ativos.length)} />
        <Indicador rotulo="Em férias / afastadas" valor={String(ativos.filter((c) => c.situacao !== 'ativo').length)} />
        <Indicador rotulo="Com superior ou mais" valor={`${esc.pctSuperior}%`} ajuda={esc.semInformacao ? `${esc.semInformacao} sem escolaridade informada` : undefined} />
        {folha != null ? <Indicador rotulo="Folha mensal (salários)" valor={fmtMoeda(folha)} ajuda="Soma dos salários vigentes, sem encargos" />
          : <Indicador rotulo="Formações e cursos" valor={String(esc.certificacoes)} />}
      </div>
      <Cartao className="!p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-borda p-3">
          <div className="relative min-w-52 flex-1">
            <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
            <Entrada className="!pl-8" placeholder="Buscar por nome ou cargo" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <label className="flex items-center gap-1.5 text-sm text-texto-sec"><input type="checkbox" checked={verDesligados} onChange={(e) => setVerDesligados(e.target.checked)} /> Mostrar desligados</label>
          {rh.ehRh && <Botao onClick={() => setNovo(true)}><UserPlus size={15} className="mr-1 inline" />Nova pessoa</Botao>}
        </div>
        {!lista.length ? (
          <p className="p-6 text-center text-sm text-texto-sec">
            {rh.ehRh ? 'Nenhuma pessoa cadastrada ainda. Comece por "Nova pessoa".'
              : rh.meu ? 'Ninguém da equipe ainda. O RH define quem responde a você no cadastro de cada pessoa.'
                : 'Seu cadastro no RH ainda não está ligado ao seu usuário. Peça ao RH para fazer a ligação.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-fundo text-left text-xs uppercase text-texto-sec">
                <tr><th className="px-4 py-2">Pessoa</th><th className="px-2 py-2">Departamento</th><th className="px-2 py-2">Gestor</th><th className="px-2 py-2">Tempo de casa</th><th className="px-2 py-2">Contrato</th><th className="px-4 py-2">Situação</th></tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.id} className="cursor-pointer border-t border-borda hover:bg-lavanda/40" onClick={() => abrir(c.id)}>
                    <td className="px-4 py-2"><span className="flex items-center gap-2.5"><Avatar nome={c.nome} tamanho={32} />
                      <span><span className="block font-medium text-marinho">{c.nome}</span><span className="block text-xs text-texto-sec">{cargos.find((x) => x.id === c.cargo_id)?.nome ?? 'Sem cargo'}</span></span></span></td>
                    <td className="px-2 py-2">{setores.find((s) => s.id === c.setor_id)?.nome ?? '—'}</td>
                    <td className="px-2 py-2">{rh.colaboradores.find((g) => g.id === c.gestor_id)?.nome ?? '—'}</td>
                    <td className="whitespace-nowrap px-2 py-2">{tempoDeCasa(c.admissao, c.desligamento ?? hoje)}</td>
                    <td className="px-2 py-2">{NOME_CONTRATO[c.tipo_contrato]}</td>
                    <td className="px-4 py-2"><SelSituacao s={c.situacao} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>
      {rh.ehRh && esc.total > 0 && (
        <Cartao className="mt-4">
          <h3 className="mb-2 flex items-center gap-1.5 font-semibold"><GraduationCap size={17} /> Escolaridade da equipe</h3>
          <div className="space-y-1.5">
            {esc.porNivel.filter((n) => n.qtd).map((n) => (
              <div key={n.nivel} className="flex items-center gap-2 text-sm">
                <span className="w-44 text-texto-sec">{n.nome}</span>
                <span className="h-3 rounded bg-primary" style={{ width: `${Math.max(4, (n.qtd / esc.total) * 60)}%` }} />
                <span className="tabular-nums">{n.qtd}</span>
              </div>
            ))}
          </div>
        </Cartao>
      )}
      {novo && (
        <Modal titulo="Nova pessoa" aberto largura="max-w-2xl" onFechar={() => setNovo(false)}>
          <FormColaborador onSalvo={(id) => { setNovo(false); abrir(id); }} onCancelar={() => setNovo(false)} />
        </Modal>
      )}
    </>
  );
}

export const Indicador = ({ rotulo, valor, ajuda }: { rotulo: string; valor: string; ajuda?: string }) => (
  <Cartao><p className="text-xs text-texto-sec">{rotulo}</p><p className="text-2xl font-semibold text-marinho">{valor}</p>{ajuda && <p className="text-xs text-texto-sec">{ajuda}</p>}</Cartao>
);

function OrganogramaRh({ abrir }: { abrir: (id: string) => void }) {
  const rh = useRh();
  const { dados: cargos } = useTabela('rh_cargos');
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const ativos = rh.colaboradores.filter((c) => c.situacao !== 'desligado');
  const arvore = useMemo(() => arvorePorGestor(ativos), [ativos]);
  if (!ativos.length) return <TelaVazia icone={<Users size={28} />} titulo="Sem pessoas para mostrar" texto="O organograma é montado a partir do campo Gestor de cada pessoa." />;
  const no = (n: NoPessoa<RhColaborador>, nivel: number) => (
    <div key={n.c.id}>
      <div className="flex items-center gap-1.5 py-1" style={{ paddingLeft: nivel * 28 }}>
        {n.filhos.length ? (
          <button type="button" className="rounded p-0.5 text-texto-sec hover:bg-fundo" aria-label={fechados.has(n.c.id) ? 'Abrir equipe' : 'Fechar equipe'}
            onClick={() => setFechados((f) => { const x = new Set(f); if (x.has(n.c.id)) x.delete(n.c.id); else x.add(n.c.id); return x; })}>
            {fechados.has(n.c.id) ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
          </button>
        ) : <span className="w-5" />}
        <button type="button" onClick={() => abrir(n.c.id)} className="flex items-center gap-2.5 rounded-lg border border-borda bg-white px-3 py-1.5 text-left shadow-sm hover:border-primary">
          <Avatar nome={n.c.nome} tamanho={30} />
          <span><span className="block text-sm font-medium text-marinho">{n.c.nome}</span>
            <span className="block text-xs text-texto-sec">{cargos.find((x) => x.id === n.c.cargo_id)?.nome ?? 'Sem cargo'}{n.filhos.length ? ` · ${n.filhos.length} na equipe` : ''}</span></span>
        </button>
      </div>
      {!fechados.has(n.c.id) && n.filhos.map((f) => no(f, nivel + 1))}
    </div>
  );
  return (
    <Cartao>
      <p className="mb-3 text-sm text-texto-sec">Quem responde a quem, pelo campo Gestor do cadastro. O organograma por setores continua no menu Organograma.</p>
      {arvore.map((n) => no(n, 0))}
    </Cartao>
  );
}

function Calendario() {
  const rh = useRh();
  const { erro } = useAviso();
  const { dados: lembretes } = useTabela('rh_lembretes');
  const hoje = hojeISO();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [novo, setNovo] = useState(false);
  const [a, m] = mes.split('-').map(Number);
  const fim = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  const lista = eventos(rh.colaboradores, lembretes, `${mes}-01`, fim);
  const proximos = eventos(rh.colaboradores, lembretes, hoje, new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)).filter((e) => !e.lembrete?.concluido);
  const nome = (id: string | null) => rh.colaboradores.find((c) => c.id === id)?.nome;
  const andar = (n: number) => { const d = new Date(Date.UTC(a, m - 1 + n, 1)); setMes(d.toISOString().slice(0, 7)); };
  const concluir = async (l: RhLembrete) => {
    try { await store.atualizar('rh_lembretes', { id: l.id }, { concluido: !l.concluido }); } catch (e) { erro(textoErro(e)); }
  };
  const remover = async (l: RhLembrete) => {
    if (!confirm(`Excluir o lembrete "${l.titulo}"?`)) return;
    try { await store.remover('rh_lembretes', { id: l.id }); } catch (e) { erro(textoErro(e)); }
  };
  const linha = (e: Evento, i: number) => (
    <li key={`${e.data}-${i}`} className="flex items-center gap-3 border-t border-borda px-4 py-2 first:border-0">
      <span className="w-20 shrink-0 text-sm tabular-nums text-texto-sec">{fmtData(e.data).slice(0, 5)}</span>
      <span className={cx('rounded-full px-2 py-0.5 text-xs font-medium', e.tipo === 'aniversario' ? 'bg-pink-100 text-pink-800' : e.tipo === 'empresa' ? 'bg-lavanda text-primary' : e.tipo === 'experiencia' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-700')}>
        {e.tipo === 'aniversario' ? 'Aniversário' : e.tipo === 'empresa' ? 'Tempo de casa' : e.tipo === 'experiencia' ? 'Experiência' : NOME_TIPO_LEMBRETE[e.tipo]}
      </span>
      <span className={cx('flex-1 text-sm', e.lembrete?.concluido && 'text-texto-sec line-through')}>{e.titulo}{e.lembrete && e.colaborador_id ? ` · ${nome(e.colaborador_id) ?? ''}` : ''}</span>
      {e.lembrete && (
        <>
          <label className="flex items-center gap-1 text-xs text-texto-sec"><input type="checkbox" checked={e.lembrete.concluido} onChange={() => concluir(e.lembrete!)} /> Feito</label>
          <button type="button" className="text-texto-sec hover:text-farol-vermelho" aria-label="Excluir lembrete" onClick={() => remover(e.lembrete!)}><Trash2 size={14} /></button>
        </>
      )}
    </li>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Cartao className="!p-0">
        <div className="flex items-center gap-2 border-b border-borda p-3">
          <Botao variante="secundario" onClick={() => andar(-1)} aria-label="Mês anterior">‹</Botao>
          <h3 className="min-w-40 text-center font-semibold">{MESES_LONGOS[m - 1]} de {a}</h3>
          <Botao variante="secundario" onClick={() => andar(1)} aria-label="Próximo mês">›</Botao>
          <span className="flex-1" />
          <Botao onClick={() => setNovo(true)}><Plus size={15} className="mr-1 inline" />Lembrete</Botao>
        </div>
        {lista.length ? <ul>{lista.map(linha)}</ul> : <p className="p-6 text-center text-sm text-texto-sec">Nada neste mês.</p>}
      </Cartao>
      <Cartao>
        <h3 className="mb-2 flex items-center gap-1.5 font-semibold"><CalendarDays size={17} /> Próximos 30 dias</h3>
        {proximos.length ? (
          <ul className="space-y-1.5 text-sm">{proximos.slice(0, 12).map((e, i) => <li key={i}><span className="tabular-nums text-texto-sec">{fmtData(e.data).slice(0, 5)}</span> · {e.titulo}</li>)}</ul>
        ) : <p className="text-sm text-texto-sec">Nada nos próximos 30 dias.</p>}
        <p className="mt-3 text-xs text-texto-sec">Aniversários, tempo de casa e o fim da experiência (CLT, 45 e 90 dias) entram sozinhos a partir do cadastro.</p>
      </Cartao>
      {novo && <NovoLembrete fechar={() => setNovo(false)} />}
    </div>
  );
}

export function NovoLembrete({ fechar, colaboradorId }: { fechar: () => void; colaboradorId?: string }) {
  const rh = useRh();
  const { erro, feito } = useAviso();
  const [f, setF] = useState({ titulo: '', data: hojeISO(), tipo: 'outro' as RhLembrete['tipo'], colaborador_id: colaboradorId ?? '' });
  const salvar = async () => {
    if (!f.titulo.trim()) return erro('Escreva o lembrete.');
    try { await store.inserir('rh_lembretes', { ...f, titulo: f.titulo.trim(), colaborador_id: f.colaborador_id || null }); feito('Lembrete criado.'); fechar(); } catch (e) { erro(textoErro(e)); }
  };
  return (
    <Modal titulo="Novo lembrete" aberto onFechar={fechar}>
      <div className="space-y-3">
        <Campo rotulo="O que lembrar" obrigatorio><Entrada value={f.titulo} maxLength={200} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: Renovar o ASO" /></Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Data"><Entrada type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
          <Campo rotulo="Tipo"><Selecao value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as RhLembrete['tipo'] })}>
            {Object.entries(NOME_TIPO_LEMBRETE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao></Campo>
        </div>
        {!colaboradorId && (
          <Campo rotulo="Pessoa" ajuda="opcional"><Selecao value={f.colaborador_id} onChange={(e) => setF({ ...f, colaborador_id: e.target.value })}>
            <option value="">—</option>{rh.colaboradores.filter((c) => c.situacao !== 'desligado' && c.id !== rh.meu?.id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
        )}
        <div className="flex justify-end gap-2"><Botao variante="secundario" onClick={fechar}>Cancelar</Botao><Botao onClick={salvar}>Salvar</Botao></div>
      </div>
    </Modal>
  );
}

function Cargos() {
  const { erro, feito } = useAviso();
  const { dados: cargos } = useTabela('rh_cargos');
  const { dados: setores } = useTabela('setores');
  const rh = useRh();
  const [editando, setEditando] = useState<Partial<RhCargo> | null>(null);
  const salvar = async () => {
    const c = editando!;
    if (!c.nome?.trim()) return erro('Dê um nome ao cargo.');
    const dados = { nome: c.nome.trim(), setor_id: c.setor_id || null, descricao: c.descricao?.trim() || null, faixa_min: c.faixa_min ?? null, faixa_max: c.faixa_max ?? null };
    try {
      if (c.id) await store.atualizar('rh_cargos', { id: c.id }, dados); else await store.inserir('rh_cargos', dados);
      feito('Cargo salvo.'); setEditando(null);
    } catch (e) { erro(textoErro(e)); }
  };
  const remover = async (c: RhCargo) => {
    const n = rh.colaboradores.filter((x) => x.cargo_id === c.id).length;
    if (!confirm(n ? `${n} pessoa(s) ficarão sem cargo. Excluir "${c.nome}"?` : `Excluir o cargo "${c.nome}"?`)) return;
    try { await store.remover('rh_cargos', { id: c.id }); } catch (e) { erro(textoErro(e)); }
  };
  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/\./g, '').replace(',', '.')));
  return (
    <Cartao className="!p-0">
      <div className="flex items-center justify-between border-b border-borda p-3">
        <p className="text-sm text-texto-sec">Cargos e faixas salariais. Os departamentos são os setores de Configurações.</p>
        <Botao onClick={() => setEditando({})}><Plus size={15} className="mr-1 inline" />Novo cargo</Botao>
      </div>
      {!cargos.length ? <p className="p-6 text-center text-sm text-texto-sec">Nenhum cargo cadastrado.</p> : (
        <table className="w-full text-sm">
          <thead className="bg-fundo text-left text-xs uppercase text-texto-sec"><tr><th className="px-4 py-2">Cargo</th><th className="px-2 py-2">Departamento</th><th className="px-2 py-2">Faixa salarial</th><th className="px-2 py-2">Pessoas</th><th /></tr></thead>
          <tbody>
            {[...cargos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((c) => (
              <tr key={c.id} className="border-t border-borda">
                <td className="px-4 py-2"><button type="button" className="font-medium text-primary hover:underline" onClick={() => setEditando(c)}>{c.nome}</button>
                  {c.descricao && <span className="block max-w-md truncate text-xs text-texto-sec">{c.descricao}</span>}</td>
                <td className="px-2 py-2">{setores.find((s) => s.id === c.setor_id)?.nome ?? '—'}</td>
                <td className="whitespace-nowrap px-2 py-2">{c.faixa_min != null || c.faixa_max != null ? `${fmtMoeda(c.faixa_min)} a ${fmtMoeda(c.faixa_max)}` : '—'}</td>
                <td className="px-2 py-2">{rh.colaboradores.filter((x) => x.cargo_id === c.id && x.situacao !== 'desligado').length}</td>
                <td className="px-4 py-2 text-right"><button type="button" aria-label={`Excluir ${c.nome}`} className="text-texto-sec hover:text-farol-vermelho" onClick={() => remover(c)}><Trash2 size={15} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editando && (
        <Modal titulo={editando.id ? 'Editar cargo' : 'Novo cargo'} aberto onFechar={() => setEditando(null)}>
          <div className="space-y-3">
            <Campo rotulo="Nome" obrigatorio><Entrada value={editando.nome ?? ''} maxLength={120} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} /></Campo>
            <Campo rotulo="Departamento"><Selecao value={editando.setor_id ?? ''} onChange={(e) => setEditando({ ...editando, setor_id: e.target.value || null })}>
              <option value="">—</option>{setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Selecao></Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Salário mínimo da faixa (R$)"><Entrada inputMode="decimal" defaultValue={editando.faixa_min ?? ''} onChange={(e) => setEditando({ ...editando, faixa_min: num(e.target.value) })} /></Campo>
              <Campo rotulo="Salário máximo da faixa (R$)"><Entrada inputMode="decimal" defaultValue={editando.faixa_max ?? ''} onChange={(e) => setEditando({ ...editando, faixa_max: num(e.target.value) })} /></Campo>
            </div>
            <Campo rotulo="Responsabilidades" ajuda="o que a pessoa faz neste cargo"><Texto rows={4} maxLength={4000} value={editando.descricao ?? ''} onChange={(e) => setEditando({ ...editando, descricao: e.target.value })} /></Campo>
            <div className="flex justify-end gap-2"><Botao variante="secundario" onClick={() => setEditando(null)}>Cancelar</Botao><Botao onClick={salvar}>Salvar</Botao></div>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}

function QuemERh() {
  const { empresa } = useEu();
  const { erro, feito } = useAviso();
  const rh = useRh();
  const { dados: usuarios } = useTabela('usuarios', { empresa_id: empresa.id });
  const [sel, setSel] = useState<string[] | null>(null);
  const atual = sel ?? rh.config?.usuarios_rh ?? [];
  const pessoas = usuarios.filter((u) => u.ativo && u.perfil !== 'admin').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const salvar = async () => {
    try {
      if (rh.config) await store.atualizar('rh_config', { id: rh.config.id }, { usuarios_rh: atual });
      else await store.inserir('rh_config', { usuarios_rh: atual });
      feito('Equipe de RH salva.'); setSel(null);
    } catch (e) { erro(textoErro(e)); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Cartao>
        <h3 className="font-semibold">Quem é o RH</h3>
        <p className="mb-3 text-sm text-texto-sec">Essas pessoas veem e editam todos os cadastros, salários e feedbacks. O Administrador sempre pode.</p>
        <div className="space-y-1">
          {pessoas.map((u) => (
            <label key={u.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-fundo">
              <input type="checkbox" checked={atual.includes(u.id)} onChange={(e) => setSel(e.target.checked ? [...atual, u.id] : atual.filter((x) => x !== u.id))} />
              <span className="flex-1">{u.nome}</span><span className="text-xs text-texto-sec">{NOME_PERFIL[u.perfil]}</span>
            </label>
          ))}
          {!pessoas.length && <p className="text-sm text-texto-sec">Cadastre os usuários em Configurações › Usuários.</p>}
        </div>
        <div className="mt-3 flex justify-end"><Botao onClick={salvar} disabled={sel == null}>Salvar</Botao></div>
      </Cartao>
      <Cartao>
        <h3 className="mb-2 font-semibold">Quem vê o quê</h3>
        <ul className="space-y-2 text-sm">
          <li><b>Administrador:</b> tudo, e escolhe quem é o RH.</li>
          <li><b>RH:</b> todos os cadastros, cargos, salários, feedbacks e lembretes.</li>
          <li><b>Gestor:</b> a própria equipe (quem responde a ele, direta ou indiretamente) e os feedbacks dela. Não vê salários.</li>
          <li><b>Colaborador:</b> em Meu espaço › Meu RH, os próprios dados, o próprio histórico salarial e os feedbacks que foram liberados para ele.</li>
        </ul>
        <p className="mt-3 text-xs text-texto-sec">Para tirar o acesso de um gestor, restrinja o módulo Gestão de Pessoas em Configurações › Níveis e módulos. Tudo isso é conferido também no banco de dados.</p>
      </Cartao>
    </div>
  );
}

export { NOME_ESCOLARIDADE };
