import { useMemo } from 'react';
import { Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CheckCircle2, Lightbulb, Star, TriangleAlert } from 'lucide-react';
import { Botao, Cartao, TextoSalvo, cx, useAviso } from '@/components/ui';
import { AREAS_RAIOX, NIVEIS, NOTA_MAX_SEM_EVIDENCIA, TOTAL_PERGUNTAS, leituraPct, resumoRaioX } from '@/domain/raioX';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { ConsultoriaDiagnostico, ConsultoriaResposta } from '@/types/db';

export const TIPO_DIAG: Record<ConsultoriaDiagnostico['tipo'], string> = { inicial: 'Inicial', acompanhamento: 'Acompanhamento', final: 'Final' };
const curto = (nome: string) => nome.split(' ')[0];

// ---------------------------------------------------------------------
/** Questionário do Raio-X: a pessoa escolhe a frase que mais parece com a empresa hoje. */
export function QuestionarioRaioX({ d, respostas, editavel }: { d: ConsultoriaDiagnostico; respostas: ConsultoriaResposta[]; editavel: boolean }) {
  const { erro } = useAviso();
  const resp = (cod: string) => respostas.find((r) => r.pergunta === cod);
  const gravar = async (cod: string, patch: { nota?: number; evidencia?: string | null }) => {
    const r = resp(cod);
    try {
      if (r) await store.atualizar('consultoria_respostas', { id: r.id }, patch);
      else if (patch.nota) await store.inserir('consultoria_respostas', { diagnostico_id: d.id, pergunta: cod, nota: patch.nota, evidencia: patch.evidencia ?? null });
    } catch (e) { erro(textoErro(e)); }
  };
  const escolher = (cod: string, nota: number) => {
    const ev = resp(cod)?.evidencia?.trim();
    if (nota > NOTA_MAX_SEM_EVIDENCIA && !ev) return erro('Para nota 4 ou 5, anote primeiro a evidência (o que você viu).');
    void gravar(cod, { nota });
  };
  const salvarEvidencia = async (cod: string, texto: string) => {
    const r = resp(cod); const ev = texto.trim().slice(0, 1000) || null;
    if (!r) { if (ev) erro('Escolha o nível antes de anotar a evidência.'); return; }
    if (!ev && r.nota > NOTA_MAX_SEM_EVIDENCIA) { await gravar(cod, { nota: NOTA_MAX_SEM_EVIDENCIA, evidencia: null }); erro('Sem evidência, a nota voltou para 3.'); return; }
    await gravar(cod, { evidencia: ev });
  };
  const mudarPeso = (area: string, v: number) =>
    store.atualizar('consultoria_diagnosticos', { id: d.id }, { pesos: { ...d.pesos, [area]: v } }).catch((er) => erro(textoErro(er)));

  return (
    <div className="space-y-3">
      <p className="text-sm text-texto-sec">Leia a pergunta, converse sobre os pontos de "Observe" e escolha a frase que mais parece com a empresa hoje. Notas 4 e 5 só com evidência. Tempo previsto: 15 a 20 minutos.</p>
      {AREAS_RAIOX.map((a) => (
        <Cartao key={a.codigo}>
          <div className="mb-2 flex flex-wrap items-center gap-3 border-b border-borda pb-2">
            <h3 className="font-semibold text-marinho">{a.nome}</h3>
            <label className="ml-auto flex items-center gap-2 text-xs text-texto-sec" title="Peso 3 = é onde mais dói para o cliente (vem do Canvas da Dor).">
              Peso para o cliente
              <select disabled={!editavel} value={d.pesos?.[a.codigo] ?? 1} onChange={(e) => mudarPeso(a.codigo, Number(e.target.value))}
                className="rounded-lg border border-borda bg-white px-2 py-1 text-sm text-texto disabled:bg-fundo">
                <option value={1}>1 · normal</option><option value={2}>2 · importa</option><option value={3}>3 · dói muito</option>
              </select>
            </label>
          </div>
          <div className="space-y-4">
            {a.perguntas.map((p) => {
              const r = resp(p.codigo);
              const frases = [p.n1, 'Entre uma frase e outra.', p.n3, 'Entre uma frase e outra.', p.n5];
              return (
                <div key={p.codigo} data-pergunta={p.codigo}>
                  <p className="font-medium"><span className="mr-2 font-mono text-xs text-texto-sec">{p.codigo}</span>{p.texto}</p>
                  <p className="mb-2 mt-1 flex flex-wrap gap-1 text-xs">
                    <span className="text-texto-sec">Observe:</span>
                    {p.observar.map((o) => <span key={o} className="rounded-full bg-fundo px-2 py-0.5">{o}</span>)}
                  </p>
                  <div className="grid gap-1.5 md:grid-cols-5">
                    {frases.map((f, i) => {
                      const nota = i + 1; const marcada = r?.nota === nota;
                      return (
                        <button key={nota} type="button" disabled={!editavel} onClick={() => escolher(p.codigo, nota)}
                          className={cx('rounded-lg border p-2 text-left text-xs leading-snug', marcada ? 'border-primary bg-lavanda ring-1 ring-primary' : 'border-borda', editavel && !marcada && 'hover:border-primary', !editavel && !marcada && 'opacity-60')}>
                          <span className="mb-0.5 block font-semibold text-marinho">{nota} · {NIVEIS[nota]}</span>
                          <span className={cx(nota % 2 === 0 && 'italic text-texto-sec')}>{f}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2">
                    {editavel
                      ? <TextoSalvo key={`${p.codigo}-${r?.id ?? 'nova'}`} rows={2} valor={r?.evidencia ?? ''} placeholder="Evidência: o que você viu (planilha, relatório, conversa). Obrigatória para nota 4 ou 5."
                          salvar={(v) => salvarEvidencia(p.codigo, v)} />
                      : r?.evidencia && <p className="rounded-lg bg-fundo px-3 py-2 text-sm"><span className="text-texto-sec">Evidência: </span>{r.evidencia}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </Cartao>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
/** Resultado: radar (com o diagnóstico anterior para comparar), leitura, pontos fortes e prioridades. */
export function ResultadoRaioX({ d, respostas, anterior, respostasAnterior, aoVirarAchado }: {
  d: ConsultoriaDiagnostico; respostas: ConsultoriaResposta[];
  anterior?: ConsultoriaDiagnostico; respostasAnterior?: ConsultoriaResposta[];
  aoVirarAchado?: (p: ReturnType<typeof resumoRaioX>['prioridades'][number]) => void;
}) {
  const r = useMemo(() => resumoRaioX(respostas, d.pesos), [respostas, d.pesos]);
  const ra = useMemo(() => (anterior && respostasAnterior ? resumoRaioX(respostasAnterior, anterior.pesos) : null), [anterior, respostasAnterior]);
  const dados = r.areas.map((a, i) => ({ area: curto(a.nome), atual: a.r?.pct ?? 0, anterior: ra?.areas[i].r?.pct ?? 0 }));
  const nomeAtual = `${TIPO_DIAG[d.tipo]} (${fmtData(d.data)})`;
  const nomeAnt = anterior ? `${TIPO_DIAG[anterior.tipo]} (${fmtData(anterior.data)})` : '';

  if (!r.respondidas) return <Cartao className="text-center text-sm text-texto-sec">O resultado aparece quando as primeiras perguntas forem respondidas.</Cartao>;
  const fracas = r.areas.filter((a) => a.r).sort((x, y) => x.r!.pct - y.r!.pct);
  const melhor = fracas[fracas.length - 1]; const pior = fracas[0];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Cartao>
          <div className="mb-1 flex items-baseline justify-between">
            <h3 className="font-semibold">Maturidade por área</h3>
            <span className="text-sm text-texto-sec">{r.respondidas} de {TOTAL_PERGUNTAS} respondidas</span>
          </div>
          <div className="h-80">
            <ResponsiveContainer>
              <RadarChart data={dados} outerRadius="72%">
                <PolarGrid stroke="#DEE2E6" />
                <PolarAngleAxis dataKey="area" tick={{ fontSize: 12, fill: '#495057' }} />
                <PolarRadiusAxis domain={[0, 100]} tickCount={6} tick={{ fontSize: 10, fill: '#868E96' }} angle={90} />
                {ra && <Radar name={nomeAnt} dataKey="anterior" stroke="#868E96" strokeDasharray="4 3" strokeWidth={2} fill="#868E96" fillOpacity={0.08} />}
                <Radar name={nomeAtual} dataKey="atual" stroke="#3B5BDB" strokeWidth={2} fill="#3B5BDB" fillOpacity={0.18} dot={{ r: 3 }} />
                <Tooltip formatter={(v: number) => `${v}%`} />
                {ra && <Legend wrapperStyle={{ fontSize: 12 }} />}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </Cartao>
        <Cartao>
          <p className="text-sm text-texto-sec">Maturidade geral</p>
          <p className="text-4xl font-semibold tabular-nums text-marinho">{r.geral}%
            {ra?.geral != null && r.geral != null && <span className={cx('ml-2 text-base', r.geral >= ra.geral ? 'text-green-700' : 'text-red-700')}>{r.geral >= ra.geral ? '+' : ''}{r.geral - ra.geral} pts</span>}
          </p>
          <p className="mb-3 text-sm font-medium">{leituraPct(r.geral ?? 0)}</p>
          {melhor && pior && melhor !== pior && (
            <p className="mb-3 rounded-lg bg-lavanda px-3 py-2 text-sm">
              A empresa está <b>{leituraPct(melhor.r!.pct)}</b> em {melhor.nome} ({melhor.r!.pct}%) e <b>{leituraPct(pior.r!.pct)}</b> em {pior.nome} ({pior.r!.pct}%).
            </p>
          )}
          <table className="w-full text-sm">
            <tbody>
              {r.areas.map((a, i) => (
                <tr key={a.codigo} className="border-t border-borda">
                  <td className="py-1.5">{a.nome}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.r ? `${a.r.pct}%` : '—'}</td>
                  <td className="py-1.5 pl-2 text-xs text-texto-sec">{a.r ? leituraPct(a.r.pct) : ''}</td>
                  {ra && <td className="py-1.5 pl-2 text-right text-xs tabular-nums text-texto-sec">{ra.areas[i].r ? `antes ${ra.areas[i].r!.pct}%` : ''}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </Cartao>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao>
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><TriangleAlert size={17} className="text-amber-600" />Onde atacar primeiro</h3>
          <p className="mb-2 text-xs text-texto-sec">Prioridade = (5 − nota) × peso para o cliente.</p>
          <ol className="space-y-2 text-sm">
            {r.prioridades.map((p, i) => (
              <li key={p.codigo} className="rounded-lg border border-borda p-2">
                <div className="flex items-start gap-2">
                  <span className="font-semibold text-marinho">{i + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.texto}</p>
                    <p className="text-xs text-texto-sec">{AREAS_RAIOX.find((a) => a.codigo === p.area)?.nome} · nota {p.nota} ({NIVEIS[p.nota]}) · peso {p.peso} · prioridade {p.prioridade}</p>
                    <p className="mt-1 text-xs"><span className="text-texto-sec">Para chegar a 5: </span>{p.n5}</p>
                  </div>
                  {aoVirarAchado && <Botao variante="secundario" onClick={() => aoVirarAchado(p)}>Virar achado</Botao>}
                </div>
              </li>
            ))}
            {!r.prioridades.length && <li className="text-texto-sec">Nenhuma lacuna nas respostas até agora.</li>}
          </ol>
        </Cartao>
        <Cartao>
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><Star size={17} className="text-green-600" />Pontos fortes</h3>
          <ul className="space-y-1.5 text-sm">
            {r.fortes.map((p) => <li key={p.codigo} className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-green-600" />{p.texto} <span className="text-texto-sec">({NIVEIS[p.nota]})</span></li>)}
            {!r.fortes.length && <li className="text-texto-sec">Ainda sem notas 4 ou 5.</li>}
          </ul>
          <h3 className="mb-2 mt-4 flex items-center gap-2 font-semibold"><Lightbulb size={17} className="text-primary" />Melhorias típicas das áreas mais fracas</h3>
          <ul className="space-y-1.5 text-sm">
            {fracas.slice(0, 2).map((a) => <li key={a.codigo}><b>{a.nome}:</b> {AREAS_RAIOX.find((x) => x.codigo === a.codigo)?.melhorias}</li>)}
          </ul>
        </Cartao>
      </div>
    </div>
  );
}
