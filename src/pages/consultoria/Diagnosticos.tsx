import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useTabela } from '@/hooks/useTabela';
import { Abas, Botao, Cartao, Selecao, useAviso } from '@/components/ui';
import { AREAS_RAIOX, NIVEIS, TOTAL_PERGUNTAS } from '@/domain/raioX';
import { hojeISO } from '@/domain/calc';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { ConsultoriaDiagnostico } from '@/types/db';
import { QuestionarioRaioX, ResultadoRaioX, TIPO_DIAG } from './RaioX';
import { PainelCanvas, PainelSwot } from './SwotCanvas';

type Vista = 'resultado' | 'questionario' | 'canvas' | 'swot';

/** Diagnósticos de um cliente. A S.I. edita; o cliente vê tudo, só para leitura. */
export function PainelDiagnosticos({ clienteId, editavel }: { clienteId: string; editavel: boolean }) {
  const { erro, feito } = useAviso();
  const { dados: diags, carregando } = useTabela('consultoria_diagnosticos', { cliente_id: clienteId });
  const { dados: todasResp } = useTabela('consultoria_respostas');
  const ordenados = useMemo(() => [...diags].sort((a, b) => b.data.localeCompare(a.data) || b.criado_em.localeCompare(a.criado_em)), [diags]);
  const [selId, setSelId] = useState<string>('');
  const [vista, setVista] = useState<Vista>(editavel ? 'questionario' : 'resultado');
  const d = ordenados.find((x) => x.id === selId) ?? ordenados[0];
  const respostas = useMemo(() => todasResp.filter((r) => r.diagnostico_id === d?.id), [todasResp, d?.id]);
  // Comparação: o diagnóstico anterior a este (mais antigo, já concluído).
  const anterior = d && ordenados.find((x) => x.id !== d.id && x.status === 'concluido' && (x.data < d.data || (x.data === d.data && x.criado_em < d.criado_em)));
  const respAnt = useMemo(() => todasResp.filter((r) => r.diagnostico_id === anterior?.id), [todasResp, anterior?.id]);

  const criar = async (tipo: ConsultoriaDiagnostico['tipo']) => {
    try {
      const n = await store.inserir('consultoria_diagnosticos', { cliente_id: clienteId, tipo, data: hojeISO(), pesos: ordenados[0]?.pesos ?? {} });
      setSelId(n.id); setVista('questionario'); feito('Diagnóstico criado.');
    } catch (e) { erro(textoErro(e)); }
  };
  const mudar = (p: Partial<ConsultoriaDiagnostico>) => d && store.atualizar('consultoria_diagnosticos', { id: d.id }, p).catch((e) => erro(textoErro(e)));
  const virarAchado = async (p: Parameters<NonNullable<Parameters<typeof ResultadoRaioX>[0]['aoVirarAchado']>>[0]) => {
    if (!d) return;
    const ev = respostas.find((r) => r.pergunta === p.codigo)?.evidencia;
    try {
      await store.inserir('consultoria_achados', {
        cliente_id: clienteId, diagnostico_id: d.id, area: p.area, titulo: p.texto,
        situacao: `Hoje: ${NIVEIS[p.nota]} (nota ${p.nota} de 5).${p.nota === 1 ? ` ${p.n1}` : p.nota === 3 ? ` ${p.n3}` : ''}`.slice(0, 2000),
        evidencia: ev ?? null, recomendacao: `Chegar a: ${p.n5} ${AREAS_RAIOX.find((a) => a.codigo === p.area)?.melhorias ?? ''}`.slice(0, 2000),
        prioridade: p.prioridade >= 8 ? 'alta' : p.prioridade >= 4 ? 'media' : 'baixa',
      });
      feito('Achado criado. Veja na aba Achados.');
    } catch (e) { erro(textoErro(e)); }
  };

  if (carregando) return <p className="text-texto-sec">Carregando…</p>;
  if (!d) return (
    <Cartao className="text-center text-sm text-texto-sec">
      <p className="mb-3">{editavel ? 'Nenhum diagnóstico ainda. Comece pelo Raio-X inicial: 8 perguntas (15 a 20 minutos com o dono e o gestor), o Canvas da Dor e a análise SWOT.' : 'A consultoria ainda não fez o diagnóstico.'}</p>
      {editavel && <Botao onClick={() => criar('inicial')}><Plus size={15} className="mr-1 inline" />Começar o Raio-X inicial</Botao>}
    </Cartao>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Selecao className="!w-auto" value={d.id} onChange={(e) => setSelId(e.target.value)} aria-label="Diagnóstico">
          {ordenados.map((x) => <option key={x.id} value={x.id}>Raio-X {TIPO_DIAG[x.tipo]} · {fmtData(x.data)}{x.status === 'concluido' ? ' · concluído' : ''}</option>)}
        </Selecao>
        <span className="text-sm text-texto-sec">{respostas.length} de {TOTAL_PERGUNTAS} respondidas</span>
        {d.status === 'concluido'
          ? <span className="flex items-center gap-1 text-sm text-green-700"><CheckCircle2 size={15} />Concluído</span>
          : editavel && <Botao variante="secundario" disabled={respostas.length < TOTAL_PERGUNTAS}
              onClick={() => mudar({ status: 'concluido' })} title={respostas.length < TOTAL_PERGUNTAS ? `Responda as ${TOTAL_PERGUNTAS} perguntas para concluir.` : undefined}>Concluir diagnóstico</Botao>}
        {editavel && d.status === 'concluido' && <Botao variante="secundario" onClick={() => mudar({ status: 'em_andamento' })}>Reabrir</Botao>}
        {editavel && (
          <div className="ml-auto flex gap-2">
            <Botao variante="secundario" onClick={() => criar('acompanhamento')}>Novo acompanhamento</Botao>
            <Botao variante="secundario" onClick={() => criar('final')}>Raio-X final</Botao>
            <button type="button" aria-label="Apagar diagnóstico" className="rounded p-2 text-texto-sec hover:text-red-700"
              onClick={() => confirm('Apagar este diagnóstico e todas as respostas?') && store.remover('consultoria_diagnosticos', { id: d.id }).then(() => setSelId('')).catch((e) => erro(textoErro(e)))}><Trash2 size={16} /></button>
          </div>
        )}
      </div>
      {anterior && <p className="text-xs text-texto-sec">Comparando com o Raio-X {TIPO_DIAG[anterior.tipo]} de {fmtData(anterior.data)} (linha tracejada).</p>}
      <Abas<Vista> ativa={vista} onChange={setVista} abas={[
        { id: 'questionario', rotulo: `Raio-X (${respostas.length}/${TOTAL_PERGUNTAS})` }, { id: 'canvas', rotulo: 'Canvas da Dor' },
        { id: 'swot', rotulo: 'Análise SWOT' }, { id: 'resultado', rotulo: 'Resultado' },
      ]} />
      {vista === 'resultado' && <ResultadoRaioX d={d} respostas={respostas} anterior={anterior} respostasAnterior={respAnt} aoVirarAchado={editavel ? virarAchado : undefined} />}
      {vista === 'questionario' && <QuestionarioRaioX key={d.id} d={d} respostas={respostas} editavel={editavel && d.status !== 'concluido'} />}
      {vista === 'canvas' && <PainelCanvas d={d} editavel={editavel && d.status !== 'concluido'} />}
      {vista === 'swot' && <PainelSwot d={d} respostas={respostas} editavel={editavel && d.status !== 'concluido'} />}
    </div>
  );
}
