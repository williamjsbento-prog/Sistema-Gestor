import { useEffect, useMemo, useState } from 'react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Ajuda, Botao, Campo, Entrada, GLOSSARIO, Modal, Selecao, Selo, Texto, useAviso } from '@/components/ui';
import { EXPLICACAO_QUADRANTE, quadrante } from '@/domain/calc';
import { prioridadeDoQuadrante, proximoCodigo } from '@/domain/projetos';
import { store } from '@/store';
import type { Iniciativa, NivelAB, Prioridade } from '@/types/db';
import { sincronizarKpis, sincronizarObjetivos, textoErro, useModulo } from './dados';
import { farolKpi } from '@/domain/calc';
import { FarolBolinha } from '@/components/ui';

interface Props { aberto: boolean; onFechar: () => void; projeto?: Iniciativa; onCriado?: (id: string) => void }

/** Cadastro e edição de projeto (dados gerais + matriz Impacto × Esforço + objetivos do mapa). */
export function FormProjeto({ aberto, onFechar, projeto, onCriado }: Props) {
  const { eu, plano } = useEu();
  const n = useNomes();
  const cfg = useModulo();
  const { dados: kpis } = useTabela('kpis');
  const { dados: lancs } = useTabela('kpi_lancamentos');
  const { dados: liKpis } = useTabela('iniciativa_kpis');
  const kpisAtuais = useMemo(() => (projeto ? liKpis.filter((l) => l.iniciativa_id === projeto.id).map((l) => l.kpi_id) : []), [liKpis, projeto]);
  const umKpi = plano === 'essencial';
  const { erro, salvo } = useAviso();
  const { dados: inis } = useTabela('iniciativas');
  const { dados: perspectivas } = useTabela('perspectivas');
  const { dados: matrizes } = useTabela('matriz');
  const { dados: links } = useTabela('iniciativa_objetivos');
  const m = projeto && matrizes.find((x) => x.iniciativa_id === projeto.id);
  const objetivosAtuais = useMemo(() => (projeto ? links.filter((l) => l.iniciativa_id === projeto.id).map((l) => l.objetivo_id) : []), [links, projeto]);

  const vazio = () => ({
    codigo: projeto?.codigo ?? proximoCodigo(inis.map((i) => i.codigo), cfg.prefixo),
    nome: projeto?.nome ?? '', setor_id: projeto?.setor_id ?? (eu.perfil === 'gestor' ? eu.setor_id ?? '' : ''),
    responsavel_id: projeto?.responsavel_id ?? eu.id, apoio_id: projeto?.apoio_id ?? '',
    inicio: projeto?.inicio ?? '', fim: projeto?.fim ?? '',
    objetivo_problema: projeto?.objetivo_problema ?? '', resultado_esperado: projeto?.resultado_esperado ?? '',
    impacto: (m?.impacto ?? '') as NivelAB | '', esforco: (m?.esforco ?? '') as NivelAB | '',
    prioridade: (projeto?.prioridade ?? 'Média') as Prioridade, prioridadeManual: false,
    report_gestao: projeto?.report_gestao ?? false, observacoes: projeto?.observacoes ?? '', rascunho: projeto?.status_manual === 'rascunho',
    objetivos: objetivosAtuais, kpis: kpisAtuais,
  });
  const [f, setF] = useState(vazio);
  const [salvando, setSalvando] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (aberto) setF(vazio()); }, [aberto, projeto?.id, objetivosAtuais.length, kpisAtuais.length, m?.impacto]);

  const q = cfg.temMatriz && f.impacto && f.esforco ? quadrante(f.impacto, f.esforco) : null;
  const prioridade = f.prioridadeManual || !q ? f.prioridade : prioridadeDoQuadrante(q);
  const setores = eu.perfil === 'admin' ? n.setores : n.setores.filter((s) => s.id === eu.setor_id);
  const datasOk = !f.inicio || !f.fim || f.fim >= f.inicio;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!datasOk) return erro('O término não pode ser antes do início.');
    setSalvando(true);
    try {
      const dados: Partial<Iniciativa> = {
        codigo: f.codigo.trim(), nome: f.nome.trim(), setor_id: f.setor_id || null, responsavel_id: f.responsavel_id || null,
        apoio_id: f.apoio_id || null, inicio: f.inicio || null, fim: f.fim || null,
        objetivo_problema: f.objetivo_problema.trim() || null, resultado_esperado: f.resultado_esperado.trim() || null,
        prioridade, report_gestao: f.report_gestao, observacoes: f.observacoes.trim() || null,
      };
      // Rascunho é escolha do usuário; cancelado só muda pelo Kanban/menu.
      if (projeto?.status_manual !== 'cancelado') dados.status_manual = f.rascunho ? 'rascunho' : null;
      let id = projeto?.id;
      if (id) await store.atualizar('iniciativas', { id }, dados);
      else id = (await store.inserir('iniciativas', { ...dados, tipo: cfg.tipo })).id;

      const matriz = { impacto: f.impacto || null, esforco: f.esforco || null, quadrante: q };
      if (cfg.temMatriz) {
        if (m) await store.atualizar('matriz', { iniciativa_id: id }, matriz);
        else if (q) await store.inserir('matriz', { iniciativa_id: id, ...matriz });
      }
      await sincronizarObjetivos(id, objetivosAtuais, f.objetivos);
      await sincronizarKpis(id, kpisAtuais, f.kpis);
      salvo();
      if (!projeto) onCriado?.(id);
      onFechar();
    } catch (e2) { erro(textoErro(e2)); }
    finally { setSalvando(false); }
  }

  const alternarObjetivo = (id: string) =>
    setF({ ...f, objetivos: f.objetivos.includes(id) ? f.objetivos.filter((x) => x !== id) : [...f.objetivos, id] });

  return (
    <Modal titulo={projeto ? `Editar ${projeto.codigo}` : cfg.novo} aberto={aberto} onFechar={onFechar} largura="max-w-3xl">
      <form onSubmit={salvar} className="space-y-5">
        <section className="grid gap-3 sm:grid-cols-[120px_1fr]">
          <Campo rotulo="Código" obrigatorio><Entrada required maxLength={20} value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} /></Campo>
          <Campo rotulo={`Nome do ${cfg.singular}`} obrigatorio><Entrada required maxLength={200} autoFocus value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Campo>
        </section>
        <section className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Setor (frente)" obrigatorio={eu.perfil === 'gestor'}>
            <Selecao required={eu.perfil === 'gestor'} value={f.setor_id} onChange={(e) => setF({ ...f, setor_id: e.target.value })}>
              {eu.perfil === 'admin' && <option value="">Sem setor</option>}
              {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Responsável">
            <Selecao value={f.responsavel_id} onChange={(e) => setF({ ...f, responsavel_id: e.target.value })}>
              <option value="">—</option>{n.usuarios.filter((u) => u.ativo).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Apoio">
            <Selecao value={f.apoio_id} onChange={(e) => setF({ ...f, apoio_id: e.target.value })}>
              <option value="">—</option>{n.usuarios.filter((u) => u.ativo).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Início planejado"><Entrada type="date" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></Campo>
          <Campo rotulo="Término planejado"><Entrada type="date" min={f.inicio || undefined} value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} /></Campo>
          <div className="flex items-end pb-2 text-xs text-texto-sec">{!datasOk ? <span className="text-farol-vermelho">Término antes do início</span> : `Sem datas, valem as das ${cfg.tarefas.toLowerCase()}.`}</div>
        </section>
        <section className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo={cfg.rotuloObjetivo}><Texto maxLength={4000} value={f.objetivo_problema} onChange={(e) => setF({ ...f, objetivo_problema: e.target.value })} placeholder={cfg.dicaObjetivo} /></Campo>
          <Campo rotulo={cfg.rotuloResultado}><Texto maxLength={4000} value={f.resultado_esperado} onChange={(e) => setF({ ...f, resultado_esperado: e.target.value })} placeholder="Como saberemos que deu certo?" /></Campo>
        </section>

        {!cfg.temMatriz && (
          <section className="grid gap-3 sm:grid-cols-3">
            <Campo rotulo="Prioridade">
              <Selecao value={f.prioridade} onChange={(e) => setF({ ...f, prioridade: e.target.value as Prioridade, prioridadeManual: true })}>
                <option>Alta</option><option>Média</option><option>Baixa</option>
              </Selecao>
            </Campo>
          </section>
        )}
        {cfg.temMatriz && <section className="rounded-lg border border-borda p-4">
          <p className="mb-3 flex items-center gap-1 text-sm font-semibold">Matriz Impacto × Esforço <Ajuda texto={GLOSSARIO.quadrante} /></p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo rotulo="Impacto">
              <Selecao value={f.impacto} onChange={(e) => setF({ ...f, impacto: e.target.value as NivelAB })}><option value="">—</option><option>Alto</option><option>Baixo</option></Selecao>
            </Campo>
            <Campo rotulo="Esforço">
              <Selecao value={f.esforco} onChange={(e) => setF({ ...f, esforco: e.target.value as NivelAB })}><option value="">—</option><option>Alto</option><option>Baixo</option></Selecao>
            </Campo>
            <Campo rotulo="Prioridade">
              <Selecao value={prioridade} onChange={(e) => setF({ ...f, prioridade: e.target.value as Prioridade, prioridadeManual: true })}>
                <option>Alta</option><option>Média</option><option>Baixa</option>
              </Selecao>
            </Campo>
          </div>
          {q && <p className="mt-2 text-sm text-texto-sec"><Selo texto={q} /> {EXPLICACAO_QUADRANTE[q]}{!f.prioridadeManual && ' A prioridade segue o quadrante.'}</p>}
        </section>}

        <section>
          <p className="mb-2 text-sm font-semibold">Indicadores (KPIs) que {cfg.artigo} {cfg.singular} deve mover</p>
          {!kpis.length && <p className="text-sm text-texto-sec">Ainda não há KPIs cadastrados.</p>}
          <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-borda p-3 sm:grid-cols-2">
            {kpis.map((k) => (
              <label key={k.id} className="flex items-center gap-2 text-sm">
                <input type={umKpi ? 'radio' : 'checkbox'} name="kpi" checked={f.kpis.includes(k.id)}
                  onChange={() => setF({ ...f, kpis: umKpi ? [k.id] : f.kpis.includes(k.id) ? f.kpis.filter((x) => x !== k.id) : [...f.kpis, k.id] })} />
                <FarolBolinha farol={farolKpi(k, lancs.filter((l) => l.kpi_id === k.id))} /> {k.nome}
              </label>
            ))}
          </div>
          {umKpi && <p className="mt-1 text-xs text-texto-sec">No Essencial, 1 KPI por {cfg.singular}. {f.kpis.length > 0 && <button type="button" className="text-primary" onClick={() => setF({ ...f, kpis: [] })}>Desmarcar</button>}</p>}
        </section>

        <section>
          <p className="mb-2 text-sm font-semibold">Objetivos estratégicos que este {cfg.singular} impulsiona</p>
          {!n.objetivos.length && <p className="text-sm text-texto-sec">Ainda não há objetivos. Monte o mapa em Estratégia → Mapa.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {[...perspectivas].sort((a, b) => a.ordem - b.ordem).map((p) => {
              const objs = n.objetivos.filter((o) => o.perspectiva_id === p.id).sort((a, b) => a.ordem - b.ordem);
              if (!objs.length) return null;
              return (
                <fieldset key={p.id} className="rounded-lg border border-borda p-3">
                  <legend className="px-1 text-xs font-semibold" style={{ color: p.cor }}>{p.nome}</legend>
                  {objs.map((o) => (
                    <label key={o.id} className="flex items-start gap-2 py-0.5 text-sm">
                      <input type="checkbox" className="mt-0.5" checked={f.objetivos.includes(o.id)} onChange={() => alternarObjetivo(o.id)} /> {o.titulo}
                    </label>
                  ))}
                </fieldset>
              );
            })}
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Observações"><Texto maxLength={4000} value={f.observacoes} onChange={(e) => setF({ ...f, observacoes: e.target.value })} /></Campo>
          <div className="space-y-2 pt-6 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={f.report_gestao} onChange={(e) => setF({ ...f, report_gestao: e.target.checked })} /> Report para Gestão <Ajuda texto={GLOSSARIO.reportGestao} /></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={f.rascunho} onChange={(e) => setF({ ...f, rascunho: e.target.checked })} /> Salvar como rascunho</label>
          </div>
        </section>

        <div className="flex justify-end gap-2 border-t border-borda pt-4">
          <Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao>
          <Botao type="submit" disabled={salvando || !datasOk}>{salvando ? 'Salvando…' : projeto ? 'Salvar' : `Criar ${cfg.singular}`}</Botao>
        </div>
      </form>
    </Modal>
  );
}
