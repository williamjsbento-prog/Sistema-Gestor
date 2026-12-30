import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardList, Copy } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import {
  Abas, Botao, Cadeado, CabecalhoPagina, CampoLinha, Cartao, Entrada, FarolBolinha, Selecao, Texto, cx, useAviso,
} from '@/components/ui';
import { farolKpi, hojeISO } from '@/domain/calc';
import { anosDisponiveis, gradeAno, lerNumero, numeroCampo, resumoAno, situacaoDoFarol, type LinhaMes } from '@/domain/kpiFicha';
import { podeCriarNoSetor, podeEditarKpi, podeLancarKpi } from '@/domain/permissions';
import { temRecurso } from '@/domain/planos';
import { proximoCodigo } from '@/domain/projetos';
import { MESES, MESES_LONGOS, fmtKpi } from '@/lib/format';
import type { Kpi, KpiAnalise, KpiLancamento } from '@/types/db';
import { PERIODICIDADES, REFERENCIAS, TIPOS_KPI, UNIDADES } from './FormKpi';

type Aba = 'lancamentos' | 'ficha' | 'analise';
type CampoLanc = 'numerador' | 'denominador' | 'resultado_direto' | 'meta';

export function FichaKpi() {
  const { id = '' } = useParams();
  const { eu, plano } = useEu();
  const ir = useNavigate();
  const { erro } = useAviso();
  const kpi = useTabela('kpis', { id }).dados[0];
  const lancs = useTabela('kpi_lancamentos', { kpi_id: id }).dados;
  const [aba, setAba] = useState<Aba>('lancamentos');
  const [ano, setAno] = useState(() => Number(hojeISO().slice(0, 4)));
  if (!kpi) return null;

  const editar = podeEditarKpi(eu, kpi);
  const excluir = async () => {
    if (!confirm(`Excluir o KPI "${kpi.nome}" e todos os lançamentos?`)) return;
    try { await store.remover('kpis', { id: kpi.id }); ir('/kpis'); } catch (e) { erro((e as Error).message); }
  };

  return (
    <>
      <CabecalhoPagina
        titulo={<span className="flex items-center gap-2"><FarolBolinha farol={farolKpi(kpi, lancs)} tamanho={14} />{kpi.nome}</span>}
        subtitulo={`${kpi.referencia} · ${kpi.unidade} · ${kpi.periodicidade}`}
        menu={editar ? [{ rotulo: 'Excluir KPI', onClick: excluir }] : undefined} />
      <Abas ativa={aba} onChange={setAba} abas={[
        { id: 'lancamentos', rotulo: 'Lançamentos' }, { id: 'ficha', rotulo: 'Ficha técnica' },
        { id: 'analise', rotulo: <span className="flex items-center gap-1">Análise crítica{!temRecurso(plano, 'analiseCritica') && <span className="text-xs text-roxo">· Profissional</span>}</span> },
      ]} />
      {aba !== 'ficha' && (
        <div className="mb-3 flex items-center gap-2">
          <span className="text-sm text-texto-sec">Ano</span>
          <Selecao className="!w-auto" value={ano} onChange={(e) => setAno(Number(e.target.value))}>
            {anosDisponiveis(lancs, Number(hojeISO().slice(0, 4))).map((a) => <option key={a} value={a}>{a}</option>)}
          </Selecao>
        </div>
      )}
      {aba === 'lancamentos' && <Lancamentos kpi={kpi} lancs={lancs} ano={ano} />}
      {aba === 'ficha' && <FichaTecnica kpi={kpi} editar={editar} />}
      {aba === 'analise' && (
        <Cadeado travado={!temRecurso(plano, 'analiseCritica')}>
          <AnaliseCritica kpi={kpi} lancs={lancs} ano={ano} />
        </Cadeado>
      )}
    </>
  );
}

// ---------- Lançamentos ----------
function Lancamentos({ kpi, lancs, ano }: { kpi: Kpi; lancs: KpiLancamento[]; ano: number }) {
  const { eu } = useEu();
  const { salvo, erro } = useAviso();
  const pode = podeLancarKpi(eu, kpi);
  const linhas = gradeAno(kpi, lancs, ano);
  const r = resumoAno(linhas);
  const [metaAno, setMetaAno] = useState('');
  const porDivisao = !!kpi.formula?.match(/[÷/]/) || lancs.some((l) => l.numerador != null || l.denominador != null);
  const [divisao, setDivisao] = useState(porDivisao);

  const gravar = async (mes: number, campos: Partial<Record<CampoLanc, number | null>>) => {
    const existe = lancs.find((l) => l.ano === ano && l.mes === mes);
    if (existe) await store.atualizar('kpi_lancamentos', { id: existe.id }, campos);
    else await store.inserir('kpi_lancamentos', { kpi_id: kpi.id, ano, mes, ...campos });
  };
  const salvarCampo = (mes: number, campo: CampoLanc) => async (txt: string) => {
    const v = lerNumero(txt);
    if (v === undefined) throw new Error('Número inválido. Use, por exemplo, 12,5.');
    if (campo === 'denominador' && v === 0) throw new Error('O denominador não pode ser zero.');
    await gravar(mes, { [campo]: v });
  };
  const aplicarMeta = async () => {
    const v = lerNumero(metaAno);
    if (v == null) return erro('Digite a meta, por exemplo 95.');
    try { for (const l of linhas) if (l.meta == null) await gravar(l.mes, { meta: v }); setMetaAno(''); salvo(); }
    catch (e) { erro((e as Error).message); }
  };
  const dadosGrafico = linhas.map((l) => ({ rotulo: MESES[l.mes - 1], Resultado: l.resultado, Meta: l.meta }));
  const cel = 'p-1.5';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Média do ano', fmtKpi(r.media, kpi.unidade)], ['Mediana', fmtKpi(r.mediana, kpi.unidade)],
          ['Meses lançados', `${r.lancados} de 12`], ['Meses na meta', r.lancados ? `${r.naMeta} de ${r.lancados}` : '—']]
          .map(([rot, v]) => <Cartao key={rot}><p className="text-xs text-texto-sec">{rot}</p><p className="text-2xl font-semibold">{v}</p></Cartao>)}
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Cartao className="overflow-x-auto p-0 xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borda p-3">
            {pode ? (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={divisao} onChange={(e) => setDivisao(e.target.checked)} />
                Calcular pela divisão (numerador ÷ denominador{kpi.unidade === '%' ? ' × 100' : ''})</label>
            ) : <span className="text-sm text-texto-sec">Você pode consultar. Lança quem cuida do setor ou o responsável pelo KPI.</span>}
            {pode && (
              <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); aplicarMeta(); }}>
                <Entrada className="!w-24" inputMode="decimal" value={metaAno} onChange={(e) => setMetaAno(e.target.value)} placeholder="Meta" aria-label="Meta para os meses sem meta" />
                <Botao type="submit" variante="secundario" disabled={!metaAno.trim()}><Copy size={14} /> Usar nos meses sem meta</Botao>
              </form>
            )}
          </div>
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-fundo text-left text-xs text-texto-sec">
              <tr>
                <th className="p-2.5">Mês</th>
                {divisao && <><th className={cel}>Numerador</th><th className={cel}>Denominador</th></>}
                <th className={cel}>{divisao ? 'Resultado' : 'Resultado'}</th>
                <th className={cel}>Meta</th><th className="p-2.5 text-center">Farol</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.mes} className="border-t border-borda">
                  <td className="p-2.5 font-medium">{MESES_LONGOS[l.mes - 1]}</td>
                  {divisao && <>
                    <td className={cel}><CampoLinha valor={numeroCampo(l.lanc?.numerador)} desabilitado={!pode} salvar={salvarCampo(l.mes, 'numerador')} /></td>
                    <td className={cel}><CampoLinha valor={numeroCampo(l.lanc?.denominador)} desabilitado={!pode} salvar={salvarCampo(l.mes, 'denominador')} /></td>
                  </>}
                  <td className={cel}>{divisao && l.lanc?.resultado_direto == null
                    ? <span className="px-1.5">{fmtKpi(l.resultado, kpi.unidade)}</span>
                    : <CampoLinha valor={numeroCampo(l.lanc?.resultado_direto)} desabilitado={!pode} salvar={salvarCampo(l.mes, 'resultado_direto')} placeholder="—" />}</td>
                  <td className={cel}><CampoLinha valor={numeroCampo(l.meta)} desabilitado={!pode} salvar={salvarCampo(l.mes, 'meta')} placeholder="—" /></td>
                  <td className="p-2.5"><span className="flex justify-center"><FarolBolinha farol={l.farol} tamanho={12} /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cartao>

        <Cartao className="xl:col-span-2">
          <p className="mb-2 font-semibold">Resultado × meta em {ano}</p>
          {r.lancados === 0 && linhas.every((l) => l.meta == null)
            ? <p className="py-10 text-center text-sm text-texto-sec">Lance os resultados para ver o gráfico.</p>
            : (
              <div className="h-64">
                <ResponsiveContainer>
                  <LineChart data={dadosGrafico} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EEF0F3" />
                    <XAxis dataKey="rotulo" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} width={48} />
                    <Tooltip formatter={(v: number) => fmtKpi(v, kpi.unidade)} />
                    <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                    <Line dataKey="Resultado" stroke="#3B5BDB" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} connectNulls isAnimationActive={false} />
                    <Line dataKey="Meta" stroke="#868E96" strokeWidth={2} strokeDasharray="5 4" dot={false} type="stepAfter" connectNulls isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          <p className="mt-2 text-xs text-texto-sec">
            Farol: verde na meta; amarelo até {kpi.tolerancia_amarelo}% fora; vermelho além disso.
            {kpi.referencia === 'Menor Melhor' ? ' Neste KPI, menor é melhor.' : ''}
          </p>
        </Cartao>
      </div>
    </div>
  );
}

// ---------- Ficha técnica ----------
function FichaTecnica({ kpi, editar }: { kpi: Kpi; editar: boolean }) {
  const { eu } = useEu();
  const n = useNomes();
  const salvar = (campo: keyof Kpi) => async (v: string) => {
    let valor: unknown = v.trim() || null;
    if (campo === 'tolerancia_amarelo') {
      const t = lerNumero(v);
      if (t == null || t < 0 || t > 100) throw new Error('A tolerância vai de 0 a 100.');
      valor = t;
    }
    if (campo === 'nome' && !valor) throw new Error('O KPI precisa de um nome.');
    if (campo === 'setor_id' && !podeCriarNoSetor(eu, (valor as string) ?? null)) throw new Error('Você só pode usar setores que você gerencia.');
    await store.atualizar('kpis', { id: kpi.id }, { [campo]: valor });
  };
  const opc = (xs: string[]) => xs.map((x) => ({ valor: x, rotulo: x }));
  const linhas: [string, keyof Kpi, Parameters<typeof CampoLinha>[0]['tipo'], { valor: string; rotulo: string }[]?][] = [
    ['Nome', 'nome', 'text'],
    ['Para que serve', 'objetivo', 'text'],
    ['Fórmula', 'formula', 'text'],
    ['Unidade', 'unidade', 'select', opc(UNIDADES)],
    ['Referência', 'referencia', 'select', opc(REFERENCIAS)],
    ['Tipo', 'tipo', 'select', opc(TIPOS_KPI)],
    ['Periodicidade', 'periodicidade', 'select', opc(PERIODICIDADES)],
    ['Tolerância do amarelo (%)', 'tolerancia_amarelo', 'text'],
    ['Como a meta é definida', 'definicao_meta', 'text'],
    ['Fonte dos dados', 'fonte', 'text'],
    ['Como coletar', 'coleta', 'text'],
    ['Setor', 'setor_id', 'select', [{ valor: '', rotulo: 'Empresa toda' }, ...n.setores.map((s) => ({ valor: s.id, rotulo: s.nome }))]],
    ['Responsável', 'responsavel_id', 'select', [{ valor: '', rotulo: 'Ninguém' }, ...n.usuarios.map((u) => ({ valor: u.id, rotulo: u.nome }))]],
    ['Objetivo estratégico', 'objetivo_id', 'select', [{ valor: '', rotulo: 'Nenhum' }, ...n.objetivos.map((o) => ({ valor: o.id, rotulo: o.titulo }))]],
    ['Observação', 'observacao', 'text'],
  ];
  return (
    <Cartao className="max-w-3xl p-0">
      <dl>
        {linhas.map(([rot, campo, tipo, opcoes]) => (
          <div key={campo} className="grid grid-cols-1 gap-1 border-t border-borda px-4 py-2.5 first:border-0 sm:grid-cols-[13rem_1fr] sm:items-center">
            <dt className="text-sm text-texto-sec">{rot}</dt>
            <dd><CampoLinha valor={campo === 'tolerancia_amarelo' ? numeroCampo(kpi.tolerancia_amarelo) : (kpi[campo] as string | null)}
              tipo={tipo} opcoes={opcoes} desabilitado={!editar} salvar={salvar(campo)} placeholder="—" /></dd>
          </div>
        ))}
      </dl>
      {!editar && <p className="border-t border-borda px-4 py-2.5 text-xs text-texto-sec">Só quem cuida do setor do KPI pode editar a ficha.</p>}
    </Cartao>
  );
}

// ---------- Análise crítica ----------
function AnaliseCritica({ kpi, lancs, ano }: { kpi: Kpi; lancs: KpiLancamento[]; ano: number }) {
  const { dados: analises, carregando } = useTabela('kpi_analises', { kpi_id: kpi.id });
  if (carregando) return null; // o formulário de cada mês nasce com a análise já gravada
  const linhas = gradeAno(kpi, lancs, ano).filter((l) => l.resultado != null).reverse();
  if (!linhas.length) return <Cartao><p className="text-sm text-texto-sec">Nenhum resultado lançado em {ano}. A análise crítica aparece para cada mês lançado.</p></Cartao>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-texto-sec">Para cada mês: o resultado ficou dentro do esperado? Por quê? O que vamos fazer? Uma ação pode virar um plano de ação com um clique.</p>
      {linhas.map((l) => {
        const a = analises.find((x) => x.ano === ano && x.mes === l.mes) ?? null;
        return <AnaliseMes key={`${ano}-${l.mes}-${a?.id ?? 'nova'}`} kpi={kpi} ano={ano} linha={l} analise={a} />;
      })}
    </div>
  );
}

const STATUS_ACAO: KpiAnalise['status'][] = ['Não Iniciado', 'Em Andamento', 'Concluído', 'Cancelado'];

function AnaliseMes({ kpi, ano, linha, analise }: { kpi: Kpi; ano: number; linha: LinhaMes; analise: KpiAnalise | null }) {
  const { eu } = useEu();
  const n = useNomes();
  const ir = useNavigate();
  const { salvo, erro } = useAviso();
  const pode = podeLancarKpi(eu, kpi);
  const sugerida = situacaoDoFarol(linha.farol);
  const [f, setF] = useState(() => ({
    situacao: analise?.situacao ?? sugerida ?? '', analise: analise?.analise ?? '', acao: analise?.acao ?? '',
    responsavel_id: analise?.responsavel_id ?? kpi.responsavel_id ?? '', prazo: analise?.prazo ?? '', status: analise?.status ?? 'Não Iniciado',
  }));
  const [ocupado, setOcupado] = useState(false);
  const mudou = !analise || f.situacao !== (analise.situacao ?? '') || f.analise !== (analise.analise ?? '') || f.acao !== (analise.acao ?? '')
    || f.responsavel_id !== (analise.responsavel_id ?? '') || f.prazo !== (analise.prazo ?? '') || f.status !== analise.status;

  const dados = () => ({
    situacao: (f.situacao || null) as KpiAnalise['situacao'], analise: f.analise.trim() || null, acao: f.acao.trim() || null,
    responsavel_id: f.responsavel_id || null, prazo: f.prazo || null, status: f.status,
  });
  const gravar = async (): Promise<KpiAnalise | null> => {
    if (analise) { await store.atualizar('kpi_analises', { id: analise.id }, dados()); return { ...analise, ...dados() }; }
    return store.inserir('kpi_analises', { kpi_id: kpi.id, ano, mes: linha.mes, ...dados() });
  };
  const salvar = async () => { setOcupado(true); try { await gravar(); salvo(); } catch (e) { erro((e as Error).message); } finally { setOcupado(false); } };

  const criarPlano = async () => {
    if (!f.acao.trim()) return;
    setOcupado(true);
    try {
      const a = await gravar();
      const codigos = (await store.listar('iniciativas')).map((i) => i.codigo);
      const mesNome = `${MESES_LONGOS[linha.mes - 1]}/${ano}`;
      const plano = await store.inserir('iniciativas', {
        tipo: 'plano', codigo: proximoCodigo(codigos, 'PA'), nome: `Plano: ${kpi.nome} (${mesNome})`.slice(0, 200),
        objetivo_problema: f.analise.trim() || `${kpi.nome} fora do esperado em ${mesNome}.`,
        setor_id: kpi.setor_id, responsavel_id: f.responsavel_id || kpi.responsavel_id || eu.id,
        observacoes: `Criado a partir da análise crítica do KPI "${kpi.nome}" (${mesNome}).`,
      });
      await store.inserir('acoes', { iniciativa_id: plano.id, o_que: f.acao.trim().slice(0, 500), responsavel_id: f.responsavel_id || plano.responsavel_id, fim: f.prazo || null, ordem: 0 });
      await store.inserir('iniciativa_kpis', { iniciativa_id: plano.id, kpi_id: kpi.id }).catch(() => undefined);
      if (kpi.objetivo_id) await store.inserir('iniciativa_objetivos', { iniciativa_id: plano.id, objetivo_id: kpi.objetivo_id }).catch(() => undefined);
      if (a) await store.atualizar('kpi_analises', { id: a.id }, { iniciativa_id: plano.id });
      salvo(); ir(`/planos/${plano.id}`);
    } catch (e) { erro((e as Error).message); setOcupado(false); }
  };

  return (
    <Cartao>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <FarolBolinha farol={linha.farol} tamanho={12} />
        <p className="font-semibold">{MESES_LONGOS[linha.mes - 1]}</p>
        <p className="text-sm text-texto-sec">Resultado {fmtKpi(linha.resultado, kpi.unidade)} · meta {fmtKpi(linha.meta, kpi.unidade)}</p>
        {analise?.iniciativa_id && <Link to={`/planos/${analise.iniciativa_id}`} className="ml-auto flex items-center gap-1 text-sm text-primary hover:underline"><ClipboardList size={15} /> Ver plano de ação</Link>}
      </div>
      <fieldset disabled={!pode || ocupado} className="grid gap-3 md:grid-cols-2">
        <label className="text-sm"><span className="mb-1 block font-medium">Situação</span>
          <Selecao value={f.situacao} onChange={(e) => setF({ ...f, situacao: e.target.value })}>
            <option value="">—</option><option>Dentro do Esperado</option><option>Fora do Esperado</option>
          </Selecao></label>
        <label className="text-sm"><span className="mb-1 block font-medium">Responsável pela ação</span>
          <Selecao value={f.responsavel_id} onChange={(e) => setF({ ...f, responsavel_id: e.target.value })}>
            <option value="">Ninguém</option>{n.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </Selecao></label>
        <label className="text-sm md:col-span-2"><span className="mb-1 block font-medium">Análise: por que o resultado foi esse?</span>
          <Texto value={f.analise} maxLength={3000} onChange={(e) => setF({ ...f, analise: e.target.value })} /></label>
        <label className="text-sm md:col-span-2"><span className="mb-1 block font-medium">Ação: o que vamos fazer?</span>
          <Entrada value={f.acao} maxLength={500} onChange={(e) => setF({ ...f, acao: e.target.value })} placeholder="Ex.: Treinar a equipe no novo roteiro de atendimento" /></label>
        <label className="text-sm"><span className="mb-1 block font-medium">Prazo</span>
          <Entrada type="date" value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} /></label>
        <label className="text-sm"><span className="mb-1 block font-medium">Status da ação</span>
          <Selecao value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as KpiAnalise['status'] })}>{STATUS_ACAO.map((s) => <option key={s}>{s}</option>)}</Selecao></label>
      </fieldset>
      {pode && (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {!analise?.iniciativa_id && podeCriarNoSetor(eu, kpi.setor_id) && (
            <Botao variante="secundario" disabled={!f.acao.trim() || ocupado} onClick={criarPlano}><ClipboardList size={15} /> Criar plano de ação</Botao>
          )}
          <Botao disabled={!mudou || ocupado} onClick={salvar} className={cx(!mudou && 'opacity-50')}>Salvar análise</Botao>
        </div>
      )}
    </Cartao>
  );
}
