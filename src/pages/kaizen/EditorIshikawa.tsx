import { forwardRef, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, HelpCircle, ListChecks, Plus, Star, X } from 'lucide-react';
import { Botao, Cartao, Entrada, Texto, useAviso } from '@/components/ui';
import { causasRaiz, cincoPorquesVazio, novoId, type DadosIshikawa } from '@/domain/ferramentas';
import { exportarSvg, quebrarTexto } from '@/lib/exportarSvg';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import { criarPlanoDaAnalise } from './acoesKaizen';
import type { PropsEditor } from './DetalheFerramenta';

const LARG = 1100, ALT = 460, ESPINHA_Y = 230, CABECA_X = 880;

export function EditorIshikawa({ f, inicial, salvar, somenteLeitura }: PropsEditor<DadosIshikawa>) {
  const [d, setD] = useState<DadosIshikawa>(() => ({ efeito: inicial?.efeito ?? '', categorias: inicial?.categorias ?? [] }));
  const navegar = useNavigate();
  const { erro } = useAviso();
  const svg = useRef<SVGSVGElement>(null);
  const raizes = causasRaiz(d);

  const mudar = (novo: DadosIshikawa) => { setD(novo); salvar(novo); };
  const mudarCat = (ci: number, fn: (c: DadosIshikawa['categorias'][number]) => DadosIshikawa['categorias'][number]) =>
    mudar({ ...d, categorias: d.categorias.map((c, i) => (i === ci ? fn(c) : c)) });

  async function investigar(texto: string) {
    try {
      const r = await store.inserir('ferramentas', {
        tipo: 'cinco_porques', titulo: `Por que: ${texto}`.slice(0, 200), setor_id: f.setor_id, kpi_id: f.kpi_id,
        responsavel_id: f.responsavel_id, dados: cincoPorquesVazio(texto) as unknown as Record<string, unknown>,
      });
      navegar(`/kaizen/${r.id}`);
    } catch (e) { erro(textoErro(e)); }
  }
  async function gerarPlano() {
    try {
      const id = await criarPlanoDaAnalise(f, d.efeito, raizes.map((c) => ({ o_que: `Eliminar a causa: ${c.texto}`, por_que: `Causa raiz (${c.categoria}) de "${d.efeito}"` })), null);
      navegar(`/planos/${id}`);
    } catch (e) { erro(textoErro(e)); }
  }

  return (
    <div className="space-y-4">
      <Cartao className="p-0">
        <div className="flex items-center justify-between border-b border-borda px-4 py-2">
          <span className="text-sm font-medium">Espinha de peixe</span>
          <div className="flex gap-1">
            <Botao variante="secundario" className="!py-1 text-xs" onClick={() => svg.current && exportarSvg(svg.current, { x: 0, y: 0, w: LARG, h: ALT }, f.titulo, 'png')}><Download size={13} className="mr-1 inline" />PNG</Botao>
            <Botao variante="secundario" className="!py-1 text-xs" onClick={() => svg.current && exportarSvg(svg.current, { x: 0, y: 0, w: LARG, h: ALT }, f.titulo, 'svg')}>SVG</Botao>
          </div>
        </div>
        <div className="overflow-x-auto p-2"><EspinhaDePeixe ref={svg} d={d} /></div>
      </Cartao>

      <Cartao>
        <label className="mb-1 block text-sm font-medium">Efeito (o problema)</label>
        <Texto rows={2} maxLength={300} disabled={somenteLeitura} value={d.efeito} placeholder="Ex.: 18% das entregas chegam atrasadas"
          onChange={(e) => mudar({ ...d, efeito: e.target.value })} />
      </Cartao>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {d.categorias.map((c, ci) => (
          <Cartao key={c.id}>
            <input className="mb-2 w-full bg-transparent font-semibold outline-none focus:text-primary" value={c.nome} disabled={somenteLeitura} maxLength={40}
              aria-label="Nome da categoria" onChange={(e) => mudarCat(ci, (x) => ({ ...x, nome: e.target.value }))} />
            <ul className="space-y-1.5">
              {c.causas.map((x, xi) => (
                <li key={x.id} className="group flex items-center gap-1">
                  <button type="button" disabled={somenteLeitura} onClick={() => mudarCat(ci, (cc) => ({ ...cc, causas: cc.causas.map((y, yi) => (yi === xi ? { ...y, raiz: !y.raiz } : y)) }))}
                    title={x.raiz ? 'Causa raiz (clique para desmarcar)' : 'Marcar como causa raiz'} aria-label="Causa raiz"
                    className={x.raiz ? 'text-amber-500' : 'text-gray-300 hover:text-amber-400'}><Star size={16} fill={x.raiz ? 'currentColor' : 'none'} /></button>
                  <Entrada className="!py-1 text-sm" value={x.texto} maxLength={160} disabled={somenteLeitura} placeholder="Descreva a causa"
                    onChange={(e) => mudarCat(ci, (cc) => ({ ...cc, causas: cc.causas.map((y, yi) => (yi === xi ? { ...y, texto: e.target.value } : y)) }))} />
                  {!somenteLeitura && <button type="button" aria-label="Remover causa" className="text-texto-sec opacity-0 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                    onClick={() => mudarCat(ci, (cc) => ({ ...cc, causas: cc.causas.filter((_, yi) => yi !== xi) }))}><X size={15} /></button>}
                </li>
              ))}
            </ul>
            {!somenteLeitura && c.causas.length < 12 && (
              <button type="button" className="mt-2 flex items-center gap-1 text-sm text-primary hover:underline"
                onClick={() => mudarCat(ci, (cc) => ({ ...cc, causas: [...cc.causas, { id: novoId(), texto: '' }] }))}><Plus size={14} />Causa</button>
            )}
          </Cartao>
        ))}
      </div>

      <Cartao>
        <h3 className="mb-1 font-semibold">Causas raiz ({raizes.length})</h3>
        <p className="mb-3 text-sm text-texto-sec">Marque com ★ as causas que mais explicam o problema. Depois aprofunde com os 5 Porquês ou transforme em plano de ação.</p>
        {raizes.length ? (
          <ul className="mb-3 space-y-1">
            {raizes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
                <Star size={14} className="text-amber-500" fill="currentColor" /><span className="font-medium">{c.texto}</span><span className="text-texto-sec">· {c.categoria}</span>
                {!somenteLeitura && <button type="button" onClick={() => investigar(c.texto)} className="ml-auto flex items-center gap-1 text-primary hover:underline"><HelpCircle size={14} />Investigar com 5 Porquês</button>}
              </li>
            ))}
          </ul>
        ) : <p className="mb-3 text-sm italic text-texto-sec">Nenhuma causa raiz marcada ainda.</p>}
        {!somenteLeitura && <Botao disabled={!raizes.length || !!f.iniciativa_id} onClick={gerarPlano} title={f.iniciativa_id ? 'Esta análise já gerou um plano' : undefined}>
          <ListChecks size={15} className="mr-1 inline" />{f.iniciativa_id ? 'Plano de ação já criado' : 'Criar plano de ação com as causas raiz'}
        </Botao>}
      </Cartao>
    </div>
  );
}

/** Desenho da espinha de peixe: 3 categorias em cima, 3 embaixo, cabeça com o efeito. */
const EspinhaDePeixe = forwardRef<SVGSVGElement, { d: DadosIshikawa }>(({ d }, ref) => {
  const cats = d.categorias;
  const metade = Math.ceil(cats.length / 2);
  const passo = (CABECA_X - 80) / Math.max(metade, 1);
  const efeito = quebrarTexto(d.efeito || 'Efeito (problema)', 22, 5);
  return (
    <svg ref={ref} viewBox={`0 0 ${LARG} ${ALT}`} className="h-auto w-full min-w-[820px]" fontFamily="Inter, system-ui, sans-serif" role="img" aria-label="Diagrama de Ishikawa">
      <defs><marker id="seta-ish" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#1E1B4B" /></marker></defs>
      <rect width={LARG} height={ALT} fill="#ffffff" />
      <line x1={30} y1={ESPINHA_Y} x2={CABECA_X} y2={ESPINHA_Y} stroke="#1E1B4B" strokeWidth={3} markerEnd="url(#seta-ish)" />
      <path d={`M${CABECA_X + 4},${ESPINHA_Y - 70} L${LARG - 20},${ESPINHA_Y - 70} Q${LARG - 6},${ESPINHA_Y} ${LARG - 20},${ESPINHA_Y + 70} L${CABECA_X + 4},${ESPINHA_Y + 70} Z`} fill="#EEF0FF" stroke="#3B5BDB" strokeWidth={2} />
      <text x={(CABECA_X + LARG - 14) / 2} y={ESPINHA_Y - (efeito.length - 1) * 8} textAnchor="middle" fontSize={13} fontWeight={600} fill="#1E1B4B">
        {efeito.map((l, i) => <tspan key={i} x={(CABECA_X + LARG - 14) / 2} dy={i ? 16 : 0}>{l}</tspan>)}
      </text>
      {cats.map((c, i) => {
        const cima = i < metade;
        const k = cima ? i : i - metade;
        const xb = 120 + passo * (k + 1) - 20;
        const yFim = cima ? 50 : ALT - 50;
        const dx = 120;
        const causas = c.causas.filter((x) => x.texto.trim()).slice(0, 6);
        return (
          <g key={c.id}>
            <line x1={xb - dx} y1={yFim} x2={xb} y2={ESPINHA_Y} stroke="#3B5BDB" strokeWidth={2} />
            <rect x={xb - dx - 60} y={cima ? yFim - 30 : yFim + 6} width={120} height={24} rx={12} fill="#3B5BDB" />
            <text x={xb - dx} y={cima ? yFim - 13 : yFim + 23} textAnchor="middle" fontSize={12} fontWeight={600} fill="#ffffff">{c.nome.slice(0, 18)}</text>
            {causas.map((x, j) => {
              const t = (j + 1) / (causas.length + 1);
              const px = xb - dx * (1 - t), py = yFim + (ESPINHA_Y - yFim) * t;
              return (
                <g key={x.id}>
                  <line x1={px - 46} y1={py} x2={px} y2={py} stroke="#7048E8" strokeWidth={1.2} />
                  <text x={px - 50} y={py + 4} textAnchor="end" fontSize={11} fill={x.raiz ? '#B45309' : '#374151'} fontWeight={x.raiz ? 700 : 400}>
                    {x.raiz ? '★ ' : ''}{x.texto.length > 26 ? x.texto.slice(0, 25) + '…' : x.texto}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
});
