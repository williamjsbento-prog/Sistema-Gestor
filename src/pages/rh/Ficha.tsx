import { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, MessageSquare, Pencil, Plus, Trash2, TrendingUp } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { Avatar, Botao, Campo, Cartao, Entrada, Modal, Selecao, Texto, cx, useAviso } from '@/components/ui';
import { hojeISO } from '@/domain/calc';
import {
  COR_TIPO_FEEDBACK, NOME_CONTRATO, NOME_ESCOLARIDADE, NOME_FORMACAO, NOME_MOTIVO_DESLIG, NOME_MOTIVO_SALARIO, NOME_TIPO_FEEDBACK,
  eventos, historicoSalarial, idade, tempoDeCasa,
} from '@/domain/rh';
import { numeroBr } from '@/domain/financas';
import { fmtData, fmtMoeda, fmtPct } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { FormacaoRh, RhColaborador, RhFeedback, RhSalario } from '@/types/db';
import { useRh } from './acesso';
import { NovoLembrete, SelSituacao } from './RH';

/** Ficha da pessoa: dados, salários (só RH), feedbacks e lembretes. */
export function Ficha({ c, voltar }: { c: RhColaborador; voltar: () => void }) {
  const rh = useRh();
  const { dados: cargos } = useTabela('rh_cargos');
  const { dados: setores } = useTabela('setores');
  const [editar, setEditar] = useState(false);
  const hoje = hojeISO();
  const cargo = cargos.find((x) => x.id === c.cargo_id);
  return (
    <>
      <button type="button" onClick={voltar} className="mb-3 inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft size={15} /> Pessoas</button>
      <Cartao className="mb-4 flex flex-wrap items-center gap-4">
        <Avatar nome={c.nome} tamanho={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold text-marinho">{c.nome}</h1>
          <p className="text-sm text-texto-sec">{cargo?.nome ?? 'Sem cargo'}{c.setor_id ? ` · ${setores.find((s) => s.id === c.setor_id)?.nome ?? ''}` : ''}
            {c.gestor_id ? ` · responde a ${rh.colaboradores.find((g) => g.id === c.gestor_id)?.nome ?? '—'}` : ''}</p>
        </div>
        <SelSituacao s={c.situacao} />
        {rh.ehRh && <Botao variante="secundario" onClick={() => setEditar(true)}><Pencil size={14} className="mr-1 inline" />Editar cadastro</Botao>}
      </Cartao>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Cartao>
            <h3 className="mb-2 font-semibold">Dados</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Dado r="Admissão" v={c.admissao ? `${fmtData(c.admissao)} (${tempoDeCasa(c.admissao, c.desligamento ?? hoje)})` : '—'} />
              <Dado r="Contrato" v={NOME_CONTRATO[c.tipo_contrato]} />
              <Dado r="Nascimento" v={c.nascimento ? `${fmtData(c.nascimento)} (${idade(c.nascimento, hoje)} anos)` : '—'} />
              <Dado r="Escolaridade" v={c.escolaridade ? NOME_ESCOLARIDADE[c.escolaridade] : '—'} />
              <Dado r="E-mail" v={c.email ?? '—'} />
              <Dado r="Telefone" v={c.telefone ?? '—'} />
              {c.desligamento && <Dado r="Desligamento" v={`${fmtData(c.desligamento)}${c.motivo_desligamento ? ` · ${NOME_MOTIVO_DESLIG[c.motivo_desligamento]}` : ''}`} />}
            </dl>
            {c.formacoes.length > 0 && (
              <>
                <h4 className="mb-1 mt-3 text-sm font-semibold">Formação e cursos</h4>
                <ul className="space-y-1 text-sm">{c.formacoes.map((f, i) => (
                  <li key={i}><span className="text-texto-sec">{NOME_FORMACAO[f.tipo]}:</span> {f.curso}{f.instituicao ? ` · ${f.instituicao}` : ''}{f.conclusao ? ` · ${f.conclusao}` : ''}</li>
                ))}</ul>
              </>
            )}
            {rh.ehRh && c.observacoes && <p className="mt-3 whitespace-pre-line rounded-lg bg-fundo p-2 text-sm text-texto-sec">{c.observacoes}</p>}
          </Cartao>
          {rh.ehRh && <Salarios c={c} faixa={cargo ? [cargo.faixa_min, cargo.faixa_max] : null} />}
          <Lembretes c={c} />
        </div>
        <Feedbacks c={c} />
      </div>
      {editar && (
        <Modal titulo="Editar cadastro" aberto largura="max-w-2xl" onFechar={() => setEditar(false)}>
          <FormColaborador atual={c} onSalvo={() => setEditar(false)} onCancelar={() => setEditar(false)} onExcluido={voltar} />
        </Modal>
      )}
    </>
  );
}

const Dado = ({ r, v }: { r: string; v: string }) => <div><dt className="text-xs text-texto-sec">{r}</dt><dd className="break-words">{v}</dd></div>;

function Salarios({ c, faixa }: { c: RhColaborador; faixa: [number | null, number | null] | null }) {
  const { erro, feito } = useAviso();
  const { dados: salarios } = useTabela('rh_salarios', { colaborador_id: c.id });
  const [novo, setNovo] = useState(false);
  const [f, setF] = useState({ vigencia: hojeISO(), valor: '', motivo: 'ajuste' as RhSalario['motivo'], observacao: '' });
  const hist = historicoSalarial(salarios, c.id);
  const atual = hist.find((s) => s.vigencia <= hojeISO());
  const salvar = async () => {
    const valor = numeroBr(f.valor);
    if (!valor || valor <= 0) return erro('Informe o valor do salário.');
    try {
      await store.inserir('rh_salarios', { colaborador_id: c.id, vigencia: f.vigencia, valor, motivo: f.motivo, observacao: f.observacao.trim() || null });
      feito('Salário registrado.'); setNovo(false); setF({ ...f, valor: '', observacao: '' });
    } catch (e) { erro(textoErro(e)); }
  };
  const remover = async (s: RhSalario) => {
    if (!confirm(`Excluir o registro de ${fmtMoeda(s.valor)} em ${fmtData(s.vigencia)}?`)) return;
    try { await store.remover('rh_salarios', { id: s.id }); } catch (e) { erro(textoErro(e)); }
  };
  const foraFaixa = atual && faixa && ((faixa[0] != null && atual.valor < faixa[0]) || (faixa[1] != null && atual.valor > faixa[1]));
  return (
    <Cartao>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 font-semibold"><TrendingUp size={17} /> Salário e histórico</h3>
        <Botao variante="secundario" onClick={() => setNovo(!novo)}><Plus size={14} className="mr-1 inline" />Reajuste</Botao>
      </div>
      <p className="text-2xl font-semibold text-marinho">{atual ? fmtMoeda(atual.valor) : '—'}</p>
      {foraFaixa && <p className="text-xs text-amber-700">Fora da faixa do cargo ({fmtMoeda(faixa![0])} a {fmtMoeda(faixa![1])}).</p>}
      {novo && (
        <div className="my-3 grid gap-2 rounded-lg bg-fundo p-3 sm:grid-cols-3">
          <Campo rotulo="A partir de"><Entrada type="date" value={f.vigencia} onChange={(e) => setF({ ...f, vigencia: e.target.value })} /></Campo>
          <Campo rotulo="Valor (R$)"><Entrada inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} placeholder="3.500,00" /></Campo>
          <Campo rotulo="Motivo"><Selecao value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value as RhSalario['motivo'] })}>
            {Object.entries(NOME_MOTIVO_SALARIO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao></Campo>
          <div className="sm:col-span-3"><Campo rotulo="Observação" ajuda="opcional"><Entrada maxLength={1000} value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></Campo></div>
          <div className="flex justify-end gap-2 sm:col-span-3"><Botao variante="secundario" onClick={() => setNovo(false)}>Cancelar</Botao><Botao onClick={salvar}>Registrar</Botao></div>
        </div>
      )}
      {hist.length > 0 && (
        <table className="mt-2 w-full text-sm">
          <tbody>{hist.map((s) => (
            <tr key={s.id} className="border-t border-borda">
              <td className="py-1.5 tabular-nums text-texto-sec">{fmtData(s.vigencia)}</td>
              <td className="py-1.5 text-right tabular-nums">{fmtMoeda(s.valor)}</td>
              <td className="py-1.5 pl-3 text-right tabular-nums text-xs">{s.variacao != null ? <span className={s.variacao >= 0 ? 'text-green-700' : 'text-farol-vermelho'}>{s.variacao > 0 ? '+' : ''}{fmtPct(s.variacao)}</span> : ''}</td>
              <td className="py-1.5 pl-3">{NOME_MOTIVO_SALARIO[s.motivo]}</td>
              <td className="py-1.5 text-right"><button type="button" aria-label="Excluir registro" className="text-texto-sec hover:text-farol-vermelho" onClick={() => remover(s)}><Trash2 size={13} /></button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <p className="mt-2 text-xs text-texto-sec">Só o RH e a própria pessoa veem o salário. O gestor não vê.</p>
    </Cartao>
  );
}

function Feedbacks({ c }: { c: RhColaborador }) {
  const { eu } = useEu();
  const rh = useRh();
  const { erro, feito } = useAviso();
  const { dados: feedbacks } = useTabela('rh_feedbacks', { colaborador_id: c.id });
  const { dados: usuarios } = useTabela('usuarios');
  const [aberto, setAberto] = useState<Partial<RhFeedback> | null>(null);
  const podeEscrever = rh.ehRh || (c.id !== rh.meu?.id);
  const salvar = async () => {
    const f = aberto!;
    if (!f.texto?.trim()) return erro('Escreva o feedback.');
    const dados = { data: f.data ?? hojeISO(), tipo: f.tipo ?? 'reconhecimento', texto: f.texto.trim(), combinados: f.combinados?.trim() || null, visivel_colaborador: !!f.visivel_colaborador };
    try {
      if (f.id) await store.atualizar('rh_feedbacks', { id: f.id }, dados);
      else await store.inserir('rh_feedbacks', { colaborador_id: c.id, ...dados });
      feito('Feedback salvo.'); setAberto(null);
    } catch (e) { erro(textoErro(e)); }
  };
  const remover = async (f: RhFeedback) => {
    if (!confirm('Excluir este feedback?')) return;
    try { await store.remover('rh_feedbacks', { id: f.id }); } catch (e) { erro(textoErro(e)); }
  };
  const lista = [...feedbacks].sort((a, b) => b.data.localeCompare(a.data));
  return (
    <Cartao>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 font-semibold"><MessageSquare size={17} /> Feedbacks</h3>
        {podeEscrever && <Botao onClick={() => setAberto({ tipo: 'reconhecimento', data: hojeISO() })}><Plus size={14} className="mr-1 inline" />Registrar</Botao>}
      </div>
      {!lista.length && <p className="text-sm text-texto-sec">Nenhum feedback registrado. Registrar com frequência (e não só quando algo dá errado) ajuda nas avaliações e no PDI.</p>}
      <ul className="space-y-3">
        {lista.map((f) => {
          const meu = f.autor_id === eu.id;
          return (
            <li key={f.id} className="rounded-lg border border-borda p-3">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                <span className={cx('rounded-full px-2 py-0.5 font-medium', COR_TIPO_FEEDBACK[f.tipo])}>{NOME_TIPO_FEEDBACK[f.tipo]}</span>
                <span className="text-texto-sec">{fmtData(f.data)} · {usuarios.find((u) => u.id === f.autor_id)?.nome ?? '—'}</span>
                <span className="flex-1" />
                <span className="inline-flex items-center gap-1 text-texto-sec">{f.visivel_colaborador ? <><Eye size={12} />Liberado para a pessoa</> : <><EyeOff size={12} />Só RH e gestão</>}</span>
              </div>
              <p className="whitespace-pre-line text-sm">{f.texto}</p>
              {f.combinados && <p className="mt-1 text-sm"><b>Combinados:</b> {f.combinados}</p>}
              {(rh.ehRh || meu) && (
                <div className="mt-1 flex gap-3 text-xs">
                  <button type="button" className="text-primary hover:underline" onClick={() => setAberto(f)}>Editar</button>
                  <button type="button" className="text-texto-sec hover:text-farol-vermelho" onClick={() => remover(f)}>Excluir</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {aberto && (
        <Modal titulo={aberto.id ? 'Editar feedback' : `Feedback para ${c.nome.split(' ')[0]}`} aberto onFechar={() => setAberto(null)}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Tipo"><Selecao value={aberto.tipo} onChange={(e) => setAberto({ ...aberto, tipo: e.target.value as RhFeedback['tipo'] })}>
                {Object.entries(NOME_TIPO_FEEDBACK).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao></Campo>
              <Campo rotulo="Data"><Entrada type="date" value={aberto.data} onChange={(e) => setAberto({ ...aberto, data: e.target.value })} /></Campo>
            </div>
            <Campo rotulo="O que foi conversado" obrigatorio ajuda="fatos e comportamentos, não rótulos"><Texto rows={5} maxLength={4000} value={aberto.texto ?? ''} onChange={(e) => setAberto({ ...aberto, texto: e.target.value })} /></Campo>
            <Campo rotulo="Combinados" ajuda="o que a pessoa e o gestor vão fazer"><Texto rows={2} maxLength={2000} value={aberto.combinados ?? ''} onChange={(e) => setAberto({ ...aberto, combinados: e.target.value })} /></Campo>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!aberto.visivel_colaborador} onChange={(e) => setAberto({ ...aberto, visivel_colaborador: e.target.checked })} />
              <span>Liberar para a pessoa ver em Meu espaço › Meu RH<span className="block text-xs text-texto-sec">Sem marcar, só o RH e a gestão dela veem.</span></span></label>
            <div className="flex justify-end gap-2"><Botao variante="secundario" onClick={() => setAberto(null)}>Cancelar</Botao><Botao onClick={salvar}>Salvar</Botao></div>
          </div>
        </Modal>
      )}
    </Cartao>
  );
}

function Lembretes({ c }: { c: RhColaborador }) {
  const { dados: lembretes } = useTabela('rh_lembretes', { colaborador_id: c.id });
  const [novo, setNovo] = useState(false);
  const hoje = hojeISO();
  const proximos = eventos([c], lembretes, hoje, `${Number(hoje.slice(0, 4)) + 1}${hoje.slice(4)}`).filter((e) => !e.lembrete?.concluido).slice(0, 6);
  return (
    <Cartao>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold">Próximas datas</h3>
        <Botao variante="secundario" onClick={() => setNovo(true)}><Plus size={14} className="mr-1 inline" />Lembrete</Botao>
      </div>
      {proximos.length ? <ul className="space-y-1 text-sm">{proximos.map((e, i) => <li key={i}><span className="tabular-nums text-texto-sec">{fmtData(e.data)}</span> · {e.titulo}</li>)}</ul>
        : <p className="text-sm text-texto-sec">Nada nos próximos 12 meses.</p>}
      {novo && <NovoLembrete colaboradorId={c.id} fechar={() => setNovo(false)} />}
    </Cartao>
  );
}

type Form = Omit<RhColaborador, 'id' | 'empresa_id' | 'criado_em' | 'atualizado_em'>;
const VAZIO: Form = {
  nome: '', email: null, telefone: null, nascimento: null, admissao: null, desligamento: null, motivo_desligamento: null, tipo_contrato: 'clt',
  situacao: 'ativo', cargo_id: null, setor_id: null, gestor_id: null, usuario_id: null, escolaridade: null, formacoes: [], observacoes: null,
};

/** Cadastro/edição da pessoa (só RH). */
export function FormColaborador({ atual, onSalvo, onCancelar, onExcluido }: { atual?: RhColaborador; onSalvo: (id: string) => void; onCancelar: () => void; onExcluido?: () => void }) {
  const { empresa } = useEu();
  const rh = useRh();
  const { erro, feito } = useAviso();
  const { dados: cargos } = useTabela('rh_cargos');
  const { dados: setores } = useTabela('setores');
  const { dados: usuarios } = useTabela('usuarios', { empresa_id: empresa.id });
  const [f, setF] = useState<Form>(() => (atual ? { ...VAZIO, ...atual } : VAZIO));
  const [salarioInicial, setSalarioInicial] = useState('');
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const vazio = (v: string) => v.trim() || null;
  const ligados = new Set(rh.colaboradores.filter((c) => c.usuario_id && c.id !== atual?.id).map((c) => c.usuario_id));
  const salvar = async () => {
    if (!f.nome.trim()) return erro('Informe o nome.');
    if (f.situacao === 'desligado' && !f.desligamento) return erro('Informe a data de desligamento.');
    const dados = { ...f, nome: f.nome.trim(), desligamento: f.situacao === 'desligado' || f.desligamento ? f.desligamento : null };
    try {
      if (atual) { await store.atualizar('rh_colaboradores', { id: atual.id }, dados); feito('Cadastro salvo.'); onSalvo(atual.id); return; }
      const novo = await store.inserir('rh_colaboradores', dados);
      const v = numeroBr(salarioInicial);
      if (v && v > 0) await store.inserir('rh_salarios', { colaborador_id: novo.id, vigencia: f.admissao ?? hojeISO(), valor: v, motivo: 'admissao', observacao: null });
      feito(`${dados.nome} cadastrada(o).`); onSalvo(novo.id);
    } catch (e) { erro(textoErro(e)); }
  };
  const excluir = async () => {
    if (!atual || !confirm(`Excluir ${atual.nome} e todo o histórico (salários, feedbacks, lembretes)? Para quem saiu da empresa, prefira marcar como Desligado.`)) return;
    try { await store.remover('rh_colaboradores', { id: atual.id }); onExcluido?.(); } catch (e) { erro(textoErro(e)); }
  };
  const formacao = (i: number, p: Partial<FormacaoRh>) => set('formacoes', f.formacoes.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Campo rotulo="Nome completo" obrigatorio><Entrada maxLength={150} value={f.nome} onChange={(e) => set('nome', e.target.value)} /></Campo></div>
        <Campo rotulo="Cargo"><Selecao value={f.cargo_id ?? ''} onChange={(e) => set('cargo_id', e.target.value || null)}>
          <option value="">—</option>{cargos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
        <Campo rotulo="Departamento"><Selecao value={f.setor_id ?? ''} onChange={(e) => set('setor_id', e.target.value || null)}>
          <option value="">—</option>{setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Selecao></Campo>
        <Campo rotulo="Gestor" ajuda="a quem responde"><Selecao value={f.gestor_id ?? ''} onChange={(e) => set('gestor_id', e.target.value || null)}>
          <option value="">—</option>{rh.colaboradores.filter((c) => c.id !== atual?.id && c.situacao !== 'desligado').map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
        <Campo rotulo="Usuário no sistema" ajuda="para ver os próprios dados e, se gestor, a equipe"><Selecao value={f.usuario_id ?? ''} onChange={(e) => set('usuario_id', e.target.value || null)}>
          <option value="">Sem acesso</option>{usuarios.filter((u) => u.ativo && !ligados.has(u.id)).map((u) => <option key={u.id} value={u.id}>{u.nome} ({u.email})</option>)}</Selecao></Campo>
        <Campo rotulo="Admissão"><Entrada type="date" value={f.admissao ?? ''} onChange={(e) => set('admissao', e.target.value || null)} /></Campo>
        <Campo rotulo="Tipo de contrato"><Selecao value={f.tipo_contrato} onChange={(e) => set('tipo_contrato', e.target.value as Form['tipo_contrato'])}>
          {Object.entries(NOME_CONTRATO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao></Campo>
        {!atual && <Campo rotulo="Salário inicial (R$)" ajuda="opcional"><Entrada inputMode="decimal" value={salarioInicial} onChange={(e) => setSalarioInicial(e.target.value)} placeholder="3.000,00" /></Campo>}
        <Campo rotulo="Situação"><Selecao value={f.situacao} onChange={(e) => set('situacao', e.target.value as Form['situacao'])}>
          <option value="ativo">Ativo</option><option value="ferias">Em férias</option><option value="afastado">Afastado</option><option value="desligado">Desligado</option></Selecao></Campo>
        {f.situacao === 'desligado' && (
          <>
            <Campo rotulo="Data do desligamento" obrigatorio><Entrada type="date" value={f.desligamento ?? ''} onChange={(e) => set('desligamento', e.target.value || null)} /></Campo>
            <Campo rotulo="Motivo"><Selecao value={f.motivo_desligamento ?? ''} onChange={(e) => set('motivo_desligamento', (e.target.value || null) as Form['motivo_desligamento'])}>
              <option value="">—</option>{Object.entries(NOME_MOTIVO_DESLIG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao></Campo>
          </>
        )}
        <Campo rotulo="Nascimento"><Entrada type="date" value={f.nascimento ?? ''} onChange={(e) => set('nascimento', e.target.value || null)} /></Campo>
        <Campo rotulo="Escolaridade"><Selecao value={f.escolaridade ?? ''} onChange={(e) => set('escolaridade', (e.target.value || null) as Form['escolaridade'])}>
          <option value="">—</option>{Object.entries(NOME_ESCOLARIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao></Campo>
        <Campo rotulo="E-mail"><Entrada type="email" maxLength={200} value={f.email ?? ''} onChange={(e) => set('email', vazio(e.target.value))} /></Campo>
        <Campo rotulo="Telefone"><Entrada maxLength={40} value={f.telefone ?? ''} onChange={(e) => set('telefone', vazio(e.target.value))} /></Campo>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between"><span className="text-sm font-medium">Formação, cursos e certificações</span>
          <button type="button" className="text-sm text-primary hover:underline" onClick={() => set('formacoes', [...f.formacoes, { tipo: 'curso', curso: '' }])}>+ Adicionar</button></div>
        {f.formacoes.map((x, i) => (
          <div key={i} className="mb-1.5 grid grid-cols-[120px_1fr_1fr_90px_24px] items-center gap-1.5">
            <Selecao value={x.tipo} onChange={(e) => formacao(i, { tipo: e.target.value as FormacaoRh['tipo'] })}>{Object.entries(NOME_FORMACAO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>
            <Entrada placeholder="Curso" maxLength={150} value={x.curso} onChange={(e) => formacao(i, { curso: e.target.value })} />
            <Entrada placeholder="Instituição" maxLength={150} value={x.instituicao ?? ''} onChange={(e) => formacao(i, { instituicao: e.target.value })} />
            <Entrada placeholder="Ano" maxLength={10} value={x.conclusao ?? ''} onChange={(e) => formacao(i, { conclusao: e.target.value })} />
            <button type="button" aria-label="Remover" className="text-texto-sec hover:text-farol-vermelho" onClick={() => set('formacoes', f.formacoes.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
      <Campo rotulo="Observações internas" ajuda="só o RH vê"><Texto rows={2} maxLength={4000} value={f.observacoes ?? ''} onChange={(e) => set('observacoes', vazio(e.target.value))} /></Campo>
      <p className="text-xs text-texto-sec">Não registre CPF, dados de saúde ou atestados aqui: o sistema guarda só o necessário para a gestão (LGPD).</p>
      <div className="flex items-center gap-2">
        {atual && <button type="button" className="text-sm text-farol-vermelho hover:underline" onClick={excluir}>Excluir cadastro</button>}
        <span className="flex-1" />
        <Botao variante="secundario" onClick={onCancelar}>Cancelar</Botao><Botao onClick={salvar}>Salvar</Botao>
      </div>
    </div>
  );
}
