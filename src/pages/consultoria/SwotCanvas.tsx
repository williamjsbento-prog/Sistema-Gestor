import { useEffect, useRef } from 'react';
import { Wand2 } from 'lucide-react';
import { Botao, Cartao, TextoSalvo, cx, useAviso } from '@/components/ui';
import { QUADRANTES_SWOT, swotSugerida, type Swot } from '@/domain/raioX';
import { canvasDorVazio, type DadosCanvasDor } from '@/domain/ferramentas';
import { EditorCanvasDor } from '@/pages/kaizen/EditorCanvasDor';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { ConsultoriaDiagnostico, ConsultoriaResposta, Ferramenta } from '@/types/db';

/** Análise SWOT do cliente: um item por linha em cada quadrante. */
export function PainelSwot({ d, respostas, editavel }: { d: ConsultoriaDiagnostico; respostas: ConsultoriaResposta[]; editavel: boolean }) {
  const { erro, feito } = useAviso();
  const swot: Swot = d.swot ?? {};
  const gravar = (novo: Swot) => store.atualizar('consultoria_diagnosticos', { id: d.id }, { swot: novo }).catch((e) => erro(textoErro(e)));
  const sugerir = async () => {
    const s = swotSugerida(respostas);
    const juntar = (a?: string, b?: string) => [a?.trim(), b?.trim()].filter(Boolean).join('\n');
    await gravar({ ...swot, forcas: juntar(swot.forcas, s.forcas), fraquezas: juntar(swot.fraquezas, s.fraquezas) });
    feito('Forças e fraquezas sugeridas a partir do Raio-X. Revise o texto.');
  };
  const vazio = !QUADRANTES_SWOT.some((q) => swot[q.id]?.trim());
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-texto-sec">
        <span className="mr-auto">Forças e fraquezas são de dentro da empresa; oportunidades e ameaças vêm de fora (mercado, concorrência, leis). Um item por linha.</span>
        {editavel && <Botao variante="secundario" onClick={sugerir} disabled={!respostas.length}><Wand2 size={15} className="mr-1 inline" />Sugerir pelo Raio-X</Botao>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {QUADRANTES_SWOT.map((q) => {
          const itens = (swot[q.id] ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
          return (
            <section key={q.id} className={cx('rounded-card border p-3', q.cor)}>
              <h3 className="font-semibold text-marinho">{q.titulo}</h3>
              <p className="mb-2 text-xs text-texto-sec">{q.dica}</p>
              {editavel
                ? <TextoSalvo key={`${d.id}-${q.id}-${swot[q.id]?.length ?? 0}`} rows={6} maxLength={2500} valor={swot[q.id] ?? ''} placeholder="Um item por linha"
                    salvar={async (v) => { await gravar({ ...swot, [q.id]: v.trim().slice(0, 2500) }); }} />
                : itens.length ? <ul className="list-disc space-y-1 pl-5 text-sm">{itens.map((t, i) => <li key={i}>{t}</li>)}</ul> : <p className="text-sm text-texto-sec">—</p>}
            </section>
          );
        })}
      </div>
      {!editavel && vazio && <Cartao className="text-center text-sm text-texto-sec">A consultoria ainda não preencheu a análise SWOT.</Cartao>}
    </div>
  );
}

/** Canvas da Dor (o mesmo do Kaizen), guardado no diagnóstico. Grava meio segundo depois da última mudança. */
export function PainelCanvas({ d, editavel }: { d: ConsultoriaDiagnostico; editavel: boolean }) {
  const { erro } = useAviso();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const pendente = useRef<DadosCanvasDor | null>(null);
  const gravar = () => {
    const dados = pendente.current; pendente.current = null;
    if (dados) store.atualizar('consultoria_diagnosticos', { id: d.id }, { canvas_dor: dados as unknown as Record<string, unknown> }).catch((e) => erro(textoErro(e)));
  };
  useEffect(() => () => { clearTimeout(timer.current); gravar(); }, [d.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const salvar = (dados: DadosCanvasDor) => { pendente.current = dados; clearTimeout(timer.current); timer.current = setTimeout(gravar, 500); };
  const inicial = (d.canvas_dor && Object.keys(d.canvas_dor).length ? d.canvas_dor : canvasDorVazio(d.dor_principal ?? '')) as unknown as DadosCanvasDor;
  return <EditorCanvasDor key={d.id} f={{ titulo: '' } as Ferramenta} inicial={inicial} salvar={salvar} somenteLeitura={!editavel} semProximoPasso />;
}
