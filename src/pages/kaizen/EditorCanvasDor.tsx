import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Fish, HelpCircle, Plus, X } from 'lucide-react';
import { useAviso, cx } from '@/components/ui';
import {
  BLOCOS_CANVAS, CORES_NOTA, canvasDorVazio, cincoPorquesVazio, ishikawaVazio, novoId, preenchimentoCanvas, prioridadeGut, textoDaDor,
  type BlocoCanvas, type DadosCanvasDor,
} from '@/domain/ferramentas';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { PropsEditor } from './DetalheFerramenta';

/** Onde cada bloco fica na grade (5 colunas no desktop). */
const POSICAO: Record<BlocoCanvas, string> = {
  dor: 'lg:col-span-3', quem: 'lg:col-span-1', onde: 'lg:col-span-1', quando: 'lg:col-span-1', impacto: 'lg:col-span-1',
  evidencias: 'lg:col-span-1', causas: 'lg:col-span-2', tentativas: 'lg:col-span-1', sucesso: 'lg:col-span-2',
};
const GUT = [
  { k: 'gravidade', t: 'Gravidade', d: ['Sem gravidade', 'Pouco grave', 'Grave', 'Muito grave', 'Extremamente grave'] },
  { k: 'urgencia', t: 'Urgência', d: ['Pode esperar', 'Pouco urgente', 'O quanto antes', 'Urgente', 'Ação imediata'] },
  { k: 'tendencia', t: 'Tendência', d: ['Não vai piorar', 'Piora a longo prazo', 'Piora a médio prazo', 'Piora a curto prazo', 'Piora rapidamente'] },
] as const;

/** Canvas da dor: deixa claro qual é o problema, quanto ele custa e o que já se sabe, antes de buscar causas. */
export function EditorCanvasDor({ f, inicial, salvar, somenteLeitura, semProximoPasso }: PropsEditor<DadosCanvasDor> & { semProximoPasso?: boolean }) {
  const [d, setD] = useState<DadosCanvasDor>(() => {
    const v = canvasDorVazio();
    return { blocos: { ...v.blocos, ...(inicial?.blocos ?? {}) }, gut: { ...v.gut, ...(inicial?.gut ?? {}) } };
  });
  const navegar = useNavigate();
  const { erro } = useAviso();
  const mudar = (novo: DadosCanvasDor) => { setD(novo); salvar(novo); };
  const mudarBloco = (b: BlocoCanvas, notas: DadosCanvasDor['blocos'][BlocoCanvas]) => mudar({ ...d, blocos: { ...d.blocos, [b]: notas } });
  const gut = prioridadeGut(d.gut);
  const pct = preenchimentoCanvas(d);

  async function abrirFerramenta(tipo: 'ishikawa' | 'cinco_porques') {
    const dor = textoDaDor(d) || f.titulo;
    const causas = (d.blocos.causas ?? []).map((n) => n.texto.trim()).filter(Boolean);
    const dados = tipo === 'ishikawa' ? ishikawaVazio(dor) : { ...cincoPorquesVazio(dor), porques: cincoPorquesVazio().porques.map((p, i) => ({ ...p, resposta: i === 0 ? causas[0] ?? '' : '' })) };
    try {
      const r = await store.inserir('ferramentas', {
        tipo, titulo: dor.slice(0, 200), pasta_id: f.pasta_id, setor_id: f.setor_id, kpi_id: f.kpi_id, responsavel_id: f.responsavel_id,
        descricao: causas.length ? `Causas suspeitas no Canvas da dor: ${causas.join('; ')}` : null, dados: dados as unknown as Record<string, unknown>,
      });
      navegar(`/kaizen/${r.id}`);
    } catch (e) { erro(textoErro(e)); }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
        <span className="flex items-center gap-2 text-texto-sec">Canvas preenchido
          <span className="h-2 w-28 overflow-hidden rounded bg-borda"><i className="block h-full bg-primary" style={{ width: `${pct}%` }} /></span>{pct}%</span>
        <span className="text-texto-sec">Dica: uma ideia por nota. Use as perguntas de cada bloco como guia.</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {BLOCOS_CANVAS.map((b) => (
          <Bloco key={b.id} classe={POSICAO[b.id]} titulo={b.titulo} pergunta={b.pergunta} destaque={b.id === 'dor'}
            notas={d.blocos[b.id] ?? []} somenteLeitura={somenteLeitura} mudar={(ns) => mudarBloco(b.id, ns)} />
        )).flatMap((el, i) => (i === 0 ? [el, <PainelGut key="gut" d={d} gut={gut} somenteLeitura={somenteLeitura} mudar={mudar} />] : [el]))}
      </div>

      {!semProximoPasso && <div className="mt-4 flex flex-wrap items-center gap-3 rounded-card border border-borda bg-white p-4">
        <p className="mr-auto text-sm"><b>Próximo passo:</b> confirme as causas suspeitas. A nova análise fica na mesma pasta.</p>
        {!somenteLeitura && <>
          <button onClick={() => abrirFerramenta('ishikawa')} className="flex items-center gap-1.5 rounded-lg border border-borda px-3 py-2 text-sm hover:border-primary hover:text-primary"><Fish size={15} />Abrir Ishikawa com esta dor</button>
          <button onClick={() => abrirFerramenta('cinco_porques')} className="flex items-center gap-1.5 rounded-lg border border-borda px-3 py-2 text-sm hover:border-primary hover:text-primary"><HelpCircle size={15} />Abrir 5 Porquês</button>
        </>}
      </div>}
    </div>
  );
}

function PainelGut({ d, gut, somenteLeitura, mudar }: { d: DadosCanvasDor; gut: ReturnType<typeof prioridadeGut>; somenteLeitura: boolean; mudar: (d: DadosCanvasDor) => void }) {
  const cor = gut.faixa === 'Alta' ? '#E03131' : gut.faixa === 'Média' ? '#F08C00' : '#2F9E44';
  return (
    <section className="rounded-card border border-borda bg-white p-3 lg:col-span-2">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">Prioridade (matriz GUT)</h3>
        <span className="text-sm font-semibold" style={{ color: cor }}>{gut.pontos} pts · {gut.faixa}</span>
      </div>
      <div className="space-y-2">
        {GUT.map((g) => {
          const v = d.gut[g.k];
          return (
            <div key={g.k} className="grid grid-cols-[90px_1fr] items-center gap-2 text-xs">
              <span className="font-medium">{g.t}</span>
              <div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} disabled={somenteLeitura} aria-label={`${g.t} ${n}`} onClick={() => mudar({ ...d, gut: { ...d.gut, [g.k]: n } })}
                      className={cx('h-6 flex-1 rounded text-[11px] font-semibold', n <= v ? 'text-white' : 'bg-fundo text-texto-sec')}
                      style={n <= v ? { background: cor } : undefined}>{n}</button>
                  ))}
                </div>
                <span className="text-texto-sec">{g.d[v - 1]}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Bloco({ classe, titulo, pergunta, notas, destaque, somenteLeitura, mudar }: {
  classe: string; titulo: string; pergunta: string; destaque?: boolean; somenteLeitura: boolean;
  notas: DadosCanvasDor['blocos'][BlocoCanvas]; mudar: (n: DadosCanvasDor['blocos'][BlocoCanvas]) => void;
}) {
  const nova = () => mudar([...notas, { id: novoId(), texto: '', cor: destaque ? CORES_NOTA[3] : CORES_NOTA[notas.length % CORES_NOTA.length] }]);
  return (
    <section className={cx('flex min-h-[170px] flex-col rounded-card border bg-white p-3', destaque ? 'border-[#FFA8A8]' : 'border-borda', classe)}>
      <h3 className={cx('text-sm font-semibold', destaque && 'text-[#C92A2A]')}>{titulo}</h3>
      <p className="mb-2 text-xs text-texto-sec">{pergunta}</p>
      <div className={cx('flex flex-1 flex-wrap content-start gap-2')}>
        {notas.map((n) => (
          <div key={n.id} className={cx('group relative rounded-md p-2 shadow-sm', destaque ? 'w-full' : 'w-full sm:w-[calc(50%-4px)] lg:w-full')} style={{ background: n.cor }}>
            <textarea value={n.texto} disabled={somenteLeitura} rows={Math.max(2, Math.ceil(n.texto.length / 28))} maxLength={500}
              autoFocus={!n.texto} placeholder="Escreva aqui…" aria-label={`Nota em ${titulo}`}
              onChange={(e) => mudar(notas.map((x) => (x.id === n.id ? { ...x, texto: e.target.value } : x)))}
              className={cx('w-full resize-none bg-transparent text-[13px] leading-snug outline-none placeholder:text-black/30', destaque && 'text-[15px] font-medium')} />
            {!somenteLeitura && (
              <div className="absolute right-1 top-1 hidden gap-1 group-focus-within:flex group-hover:flex">
                <button aria-label="Trocar cor" onClick={() => mudar(notas.map((x) => (x.id === n.id ? { ...x, cor: CORES_NOTA[(CORES_NOTA.indexOf(x.cor) + 1) % CORES_NOTA.length] } : x)))}
                  className="h-4 w-4 rounded-full border border-black/20" style={{ background: CORES_NOTA[(CORES_NOTA.indexOf(n.cor) + 1) % CORES_NOTA.length] }} />
                <button aria-label="Apagar nota" onClick={() => mudar(notas.filter((x) => x.id !== n.id))} className="rounded text-black/40 hover:text-black"><X size={14} /></button>
              </div>
            )}
          </div>
        ))}
        {!somenteLeitura && (
          <button onClick={nova} className="flex items-center gap-1 rounded-md border border-dashed border-borda px-2 py-1.5 text-xs text-texto-sec hover:border-primary hover:text-primary">
            <Plus size={13} />Nota
          </button>
        )}
      </div>
    </section>
  );
}
