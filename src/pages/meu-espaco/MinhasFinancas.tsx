import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, PiggyBank, Plus, Repeat, Trash2, Check } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { BarraProgresso, Botao, Campo, Cartao, Entrada, Modal, Selecao, TelaVazia, cx, useAviso } from '@/components/ui';
import { hojeISO } from '@/domain/calc';
import { despesasPorCategoria, lerValor, porDia, resumoMes, seisMeses, somarMes } from '@/domain/meuEspaco';
import { MESES_LONGOS, fmtData, fmtMoeda } from '@/lib/format';
import type { FinLancamento, FinMeta, FinTipo } from '@/types/db';

const COR_RECEITA = '#0CA678';
const COR_DESPESA = '#7048E8';
const CORES_META = ['#7048E8', '#3B5BDB', '#0CA678', '#F59F00', '#E64980', '#1C7ED6'];

/** Finanças pessoais: só a própria pessoa vê (RLS por usuario_id). */
export function MinhasFinancas() {
  const { dados: lancs } = useTabela('fin_lancamentos');
  const { dados: cats } = useTabela('fin_categorias');
  const { dados: metas } = useTabela('fin_metas');
  const { salvo, erro } = useAviso();
  const [mes, setMes] = useState(() => hojeISO().slice(0, 7));
  const [novo, setNovo] = useState(false);
  const [novaMeta, setNovaMeta] = useState(false);
  const [guardar, setGuardar] = useState<FinMeta | null>(null);

  // Lançamentos que repetem todo mês aparecem sozinhos ao abrir um mês novo (uma vez por mês).
  const gerados = useRef(new Set<string>());
  useEffect(() => {
    if (gerados.current.has(mes)) return;
    gerados.current.add(mes);
    const [a, m] = mes.split('-').map(Number);
    store.rpc('gerar_recorrentes', { p_ano: a, p_mes: m }).catch(() => undefined);
  }, [mes]);

  const resumo = resumoMes(lancs, mes);
  const fatias = useMemo(() => despesasPorCategoria(lancs, cats, mes), [lancs, cats, mes]);
  const barras = useMemo(() => seisMeses(lancs, mes), [lancs, mes]);
  const dias = porDia(lancs, mes);
  const cat = (id: string | null) => cats.find((c) => c.id === id);
  const [ano, m] = mes.split('-');

  const marcarPago = (l: FinLancamento) => store.atualizar('fin_lancamentos', { id: l.id }, { pago: !l.pago }).catch((e) => erro(e.message));
  const apagar = (l: FinLancamento) => {
    if (!confirm(`Excluir "${l.descricao}"?`)) return;
    store.remover('fin_lancamentos', { id: l.id }).then(salvo).catch((e) => erro(e.message));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button aria-label="Mês anterior" onClick={() => setMes(somarMes(mes, -1))} className="rounded-lg p-1.5 text-texto-sec hover:bg-lavanda hover:text-primary"><ChevronLeft size={20} /></button>
          <p className="w-40 text-center font-semibold">{MESES_LONGOS[Number(m) - 1]} {ano}</p>
          <button aria-label="Próximo mês" onClick={() => setMes(somarMes(mes, 1))} className="rounded-lg p-1.5 text-texto-sec hover:bg-lavanda hover:text-primary"><ChevronRight size={20} /></button>
        </div>
        <Botao onClick={() => setNovo(true)}><Plus size={16} /> Lançamento</Botao>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Cartao><p className="text-xs text-texto-sec">Receitas</p><p className="text-2xl font-semibold">{fmtMoeda(resumo.receitas)}</p></Cartao>
        <Cartao><p className="text-xs text-texto-sec">Despesas</p><p className="text-2xl font-semibold">{fmtMoeda(resumo.despesas)}</p>
          {resumo.aPagar > 0 && <p className="text-xs text-texto-sec">{fmtMoeda(resumo.aPagar)} ainda a pagar</p>}</Cartao>
        <Cartao><p className="text-xs text-texto-sec">Saldo</p>
          <p className={cx('text-2xl font-semibold', resumo.saldo < 0 && 'text-farol-vermelho')}>{fmtMoeda(resumo.saldo)}</p></Cartao>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Cartao className="lg:col-span-3">
          <p className="mb-2 font-semibold">Lançamentos do mês</p>
          {dias.length === 0
            ? <TelaVazia icone={<PiggyBank size={28} />} titulo="Nada lançado neste mês" texto="Registre o que entrou e o que saiu para ver para onde vai o seu dinheiro." acao={<Botao onClick={() => setNovo(true)}><Plus size={16} /> Primeiro lançamento</Botao>} />
            : dias.map(([dia, ls]) => (
              <div key={dia} className="mb-3">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-texto-sec">{fmtData(dia)}</p>
                <ul>
                  {ls.map((l) => {
                    const c = cat(l.categoria_id);
                    return (
                      <li key={l.id} className="group flex items-center gap-3 border-t border-borda py-2 first:border-0">
                        <button onClick={() => marcarPago(l)} aria-label={l.pago ? 'Marcar como não pago' : 'Marcar como pago'}
                          title={l.pago ? (l.tipo === 'receita' ? 'Recebido' : 'Pago') : 'Pendente'}
                          className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded border', l.pago ? 'border-farol-verde bg-farol-verde text-white' : 'border-borda')}>
                          {l.pago && <Check size={13} />}
                        </button>
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c?.cor ?? '#ADB5BD' }} />
                        <div className="min-w-0 flex-1">
                          <p className={cx('truncate text-sm', !l.pago && 'text-texto-sec')}>{l.descricao}
                            {(l.recorrente_mensal || l.origem_id) && <Repeat size={12} className="ml-1.5 inline text-texto-sec" aria-label="Repete todo mês" />}</p>
                          <p className="text-xs text-texto-sec">{c?.nome ?? 'Sem categoria'}{!l.pago && ' · pendente'}</p>
                        </div>
                        <span className="text-sm font-medium">{l.tipo === 'receita' ? '+' : '−'} {fmtMoeda(Number(l.valor))}</span>
                        <button onClick={() => apagar(l)} aria-label="Excluir" className="text-texto-sec opacity-0 hover:text-farol-vermelho group-hover:opacity-100 focus:opacity-100"><Trash2 size={15} /></button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
        </Cartao>

        <div className="space-y-4 lg:col-span-2">
          <Cartao>
            <p className="mb-2 font-semibold">Para onde foi o dinheiro</p>
            {fatias.length === 0 ? <p className="py-6 text-center text-sm text-texto-sec">Sem despesas neste mês.</p> : (
              <div className="flex items-center gap-3">
                <div className="h-36 w-36 shrink-0">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={fatias} dataKey="valor" nameKey="nome" innerRadius="62%" outerRadius="100%" paddingAngle={1} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
                        {fatias.map((f) => <Cell key={f.id} fill={f.cor} />)}
                      </Pie>
                      <Tooltip formatter={(v: number) => fmtMoeda(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="min-w-0 flex-1 space-y-1 text-sm">
                  {fatias.map((f) => (
                    <li key={f.id} className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.cor }} />
                      <span className="min-w-0 flex-1 truncate">{f.nome}</span>
                      <span className="text-texto-sec">{Math.round((f.valor / resumo.despesas) * 100)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Cartao>

          <Cartao>
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold">Últimos 6 meses</p>
              <div className="flex gap-3 text-xs text-texto-sec">
                <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_RECEITA }} />Receitas</span>
                <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_DESPESA }} />Despesas</span>
              </div>
            </div>
            <div className="h-44">
              <ResponsiveContainer>
                <BarChart data={barras} barGap={2} margin={{ top: 4, right: 0, left: -12, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#EEF0F3" />
                  <XAxis dataKey="rotulo" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={56}
                    tickFormatter={(v: number) => v >= 1000 ? `${Math.round(v / 1000)} mil` : String(v)} />
                  <Tooltip formatter={(v: number) => fmtMoeda(v)} cursor={{ fill: '#EEF0FF' }} />
                  <Bar dataKey="receitas" name="Receitas" fill={COR_RECEITA} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                  <Bar dataKey="despesas" name="Despesas" fill={COR_DESPESA} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Cartao>
        </div>
      </div>

      <Cartao>
        <div className="mb-3 flex items-center justify-between">
          <p className="font-semibold">Metas de economia</p>
          <Botao variante="secundario" onClick={() => setNovaMeta(true)}><Plus size={16} /> Meta</Botao>
        </div>
        {metas.length === 0 ? <p className="text-sm text-texto-sec">Crie uma meta (viagem, reserva de emergência, curso) e vá guardando aos poucos.</p> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {metas.map((mt) => {
              const pct = Math.min(100, Math.round((Number(mt.valor_guardado) / Number(mt.valor_alvo)) * 100));
              return (
                <div key={mt.id} className="rounded-lg border border-borda p-3">
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <p className="font-medium">{mt.nome}</p>
                    <button aria-label="Excluir meta" className="text-texto-sec hover:text-farol-vermelho"
                      onClick={() => confirm(`Excluir a meta "${mt.nome}"?`) && store.remover('fin_metas', { id: mt.id }).catch((e) => erro(e.message))}><Trash2 size={14} /></button>
                  </div>
                  <p className="text-sm text-texto-sec">{fmtMoeda(Number(mt.valor_guardado))} de {fmtMoeda(Number(mt.valor_alvo))}{mt.prazo && ` · até ${fmtData(mt.prazo)}`}</p>
                  <div className="my-2"><BarraProgresso pct={pct} cor={mt.cor} /></div>
                  {pct < 100
                    ? <Botao variante="secundario" className="w-full justify-center" onClick={() => setGuardar(mt)}><PiggyBank size={16} /> Guardar</Botao>
                    : <p className="text-center text-sm font-medium text-farol-verde">Meta alcançada!</p>}
                </div>
              );
            })}
          </div>
        )}
      </Cartao>

      {/* Cada janela é montada ao abrir: nasce limpa, sem herdar o que foi digitado antes. */}
      {novo && <NovoLancamento onFechar={() => setNovo(false)} mes={mes} />}
      {novaMeta && <NovaMeta onFechar={() => setNovaMeta(false)} />}
      {guardar && <GuardarNaMeta meta={guardar} onFechar={() => setGuardar(null)} />}
    </div>
  );
}

function NovoLancamento({ onFechar, mes }: { onFechar: () => void; mes: string }) {
  const { dados: cats } = useTabela('fin_categorias');
  const { salvo, erro } = useAviso();
  const hoje = hojeISO();
  const [f, setF] = useState(() => ({ tipo: 'despesa' as FinTipo, descricao: '', valor: '', data: hoje.startsWith(mes) ? hoje : `${mes}-01`, categoria_id: '', pago: true, recorrente_mensal: false }));
  const valor = lerValor(f.valor);
  const opcoes = cats.filter((c) => c.tipo === f.tipo);

  const salvar = async () => {
    if (!f.descricao.trim() || valor == null || valor <= 0) return;
    try {
      await store.inserir('fin_lancamentos', {
        tipo: f.tipo, descricao: f.descricao.trim(), valor, data: f.data,
        categoria_id: f.categoria_id || null, pago: f.pago, recorrente_mensal: f.recorrente_mensal,
      });
      salvo(); onFechar();
    } catch (e) { erro((e as Error).message); }
  };

  return (
    <Modal titulo="Novo lançamento" aberto onFechar={onFechar}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-fundo p-1">
          {(['despesa', 'receita'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setF({ ...f, tipo: t, categoria_id: '' })}
              className={cx('rounded-md py-1.5 text-sm font-medium', f.tipo === t ? 'bg-white text-texto shadow-sm' : 'text-texto-sec')}>
              {t === 'despesa' ? 'Despesa' : 'Receita'}
            </button>
          ))}
        </div>
        <Campo rotulo="Descrição" obrigatorio><Entrada autoFocus value={f.descricao} maxLength={120} onChange={(e) => setF({ ...f, descricao: e.target.value })} placeholder={f.tipo === 'despesa' ? 'Ex.: Mercado' : 'Ex.: Salário'} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Valor (R$)" obrigatorio><Entrada inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} placeholder="0,00" /></Campo>
          <Campo rotulo="Data"><Entrada type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
        </div>
        <Campo rotulo="Categoria">
          <Selecao value={f.categoria_id} onChange={(e) => setF({ ...f, categoria_id: e.target.value })}>
            <option value="">Sem categoria</option>
            {opcoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        </Campo>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.pago} onChange={(e) => setF({ ...f, pago: e.target.checked })} /> {f.tipo === 'despesa' ? 'Já paguei' : 'Já recebi'}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.recorrente_mensal} onChange={(e) => setF({ ...f, recorrente_mensal: e.target.checked })} /> Repete todo mês (aluguel, salário, assinaturas)</label>
        {f.valor && valor == null && <p className="text-xs text-farol-vermelho">Valor inválido. Use, por exemplo, 1.250,90.</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao>
          <Botao type="submit" disabled={!f.descricao.trim() || !valor}>Salvar</Botao>
        </div>
      </form>
    </Modal>
  );
}

function NovaMeta({ onFechar }: { onFechar: () => void }) {
  const { salvo, erro } = useAviso();
  const [f, setF] = useState({ nome: '', alvo: '', prazo: '', cor: CORES_META[0]! });
  const alvo = lerValor(f.alvo);
  const salvar = async () => {
    if (!f.nome.trim() || !alvo) return;
    try { await store.inserir('fin_metas', { nome: f.nome.trim(), valor_alvo: alvo, prazo: f.prazo || null, cor: f.cor }); salvo(); onFechar(); }
    catch (e) { erro((e as Error).message); }
  };
  return (
    <Modal titulo="Nova meta de economia" aberto onFechar={onFechar}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <Campo rotulo="Nome" obrigatorio><Entrada autoFocus value={f.nome} maxLength={80} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Reserva de emergência" /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Quanto quer juntar (R$)" obrigatorio><Entrada inputMode="decimal" value={f.alvo} onChange={(e) => setF({ ...f, alvo: e.target.value })} placeholder="0,00" /></Campo>
          <Campo rotulo="Até quando"><Entrada type="date" value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} /></Campo>
        </div>
        <Campo rotulo="Cor">
          <div className="flex gap-2">{CORES_META.map((c) => (
            <button key={c} type="button" aria-label={`Cor ${c}`} onClick={() => setF({ ...f, cor: c })}
              className={cx('h-7 w-7 rounded-full', f.cor === c && 'ring-2 ring-offset-2 ring-primary')} style={{ background: c }} />
          ))}</div>
        </Campo>
        <div className="flex justify-end gap-2 pt-2">
          <Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao>
          <Botao type="submit" disabled={!f.nome.trim() || !alvo}>Criar meta</Botao>
        </div>
      </form>
    </Modal>
  );
}

function GuardarNaMeta({ meta, onFechar }: { meta: FinMeta; onFechar: () => void }) {
  const { salvo, erro } = useAviso();
  const [txt, setTxt] = useState('');
  const v = lerValor(txt);
  const salvar = async (sinal: 1 | -1) => {
    if (!v) return;
    const novo = Math.max(0, Math.round((Number(meta.valor_guardado) + sinal * v) * 100) / 100);
    try { await store.atualizar('fin_metas', { id: meta.id }, { valor_guardado: novo }); salvo(); onFechar(); }
    catch (e) { erro((e as Error).message); }
  };
  return (
    <Modal titulo={`Guardar em "${meta.nome}"`} aberto onFechar={onFechar} largura="max-w-sm">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); salvar(1); }}>
        <Campo rotulo="Valor (R$)"><Entrada autoFocus inputMode="decimal" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="0,00" /></Campo>
        <div className="flex justify-between gap-2 pt-2">
          <Botao type="button" variante="fantasma" disabled={!v} onClick={() => salvar(-1)}>Retirar</Botao>
          <Botao type="submit" disabled={!v}><PiggyBank size={16} /> Guardar</Botao>
        </div>
      </form>
    </Modal>
  );
}
