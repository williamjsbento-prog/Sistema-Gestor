import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ListChecks, Plus, Target, X } from 'lucide-react';
import { Botao, Cartao, Entrada, Texto, useAviso } from '@/components/ui';
import { causaRaizSugerida, cincoPorquesVazio, novoId, type DadosCincoPorques } from '@/domain/ferramentas';
import { textoErro } from '@/pages/projetos/dados';
import { criarPlanoDaAnalise } from './acoesKaizen';
import type { PropsEditor } from './DetalheFerramenta';

export function EditorCincoPorques({ f, inicial, salvar, somenteLeitura }: PropsEditor<DadosCincoPorques>) {
  const [d, setD] = useState<DadosCincoPorques>(() => ({ ...cincoPorquesVazio(), ...inicial }));
  const navegar = useNavigate();
  const { erro } = useAviso();
  const mudar = (novo: DadosCincoPorques) => { setD(novo); salvar(novo); };
  const sugerida = causaRaizSugerida(d);

  async function gerarPlano() {
    const causa = d.causaRaiz.trim() || sugerida;
    const tarefas = d.contramedida.split('\n').map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean).map((o_que) => ({ o_que, por_que: `Causa raiz: ${causa}` }));
    try {
      const id = await criarPlanoDaAnalise(f, d.problema, tarefas.length ? tarefas : [{ o_que: `Eliminar a causa: ${causa}`, por_que: d.problema }], null);
      navegar(`/planos/${id}`);
    } catch (e) { erro(textoErro(e)); }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Cartao className="border-l-4 border-l-red-500">
        <label className="mb-1 block text-sm font-semibold">Problema</label>
        <Texto rows={2} maxLength={300} disabled={somenteLeitura} value={d.problema} placeholder="O que aconteceu, onde e quando? Seja específico."
          onChange={(e) => mudar({ ...d, problema: e.target.value })} />
      </Cartao>

      {d.porques.map((p, i) => (
        <div key={p.id}>
          <div className="flex justify-center py-1 text-texto-sec"><ArrowDown size={18} /></div>
          <Cartao className="group flex items-start gap-3">
            <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-roxo text-sm font-bold text-white">{i + 1}</span>
            <div className="flex-1">
              <p className="mb-1 text-sm text-texto-sec">Por que isso acontece{i > 0 && d.porques[i - 1].resposta ? <> — <em>“{d.porques[i - 1].resposta.slice(0, 80)}”</em></> : ''}?</p>
              <Entrada value={p.resposta} maxLength={300} disabled={somenteLeitura} placeholder="Porque…" aria-label={`Resposta do porquê ${i + 1}`}
                onChange={(e) => mudar({ ...d, porques: d.porques.map((x, j) => (j === i ? { ...x, resposta: e.target.value } : x)) })} />
            </div>
            {!somenteLeitura && d.porques.length > 1 && (
              <button type="button" aria-label="Remover porquê" className="mt-1 text-texto-sec opacity-0 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                onClick={() => mudar({ ...d, porques: d.porques.filter((_, j) => j !== i) })}><X size={16} /></button>
            )}
          </Cartao>
        </div>
      ))}
      {!somenteLeitura && d.porques.length < 10 && (
        <div className="flex justify-center py-2">
          <button type="button" className="flex items-center gap-1 text-sm text-primary hover:underline" onClick={() => mudar({ ...d, porques: [...d.porques, { id: novoId(), resposta: '' }] })}>
            <Plus size={14} />Mais um porquê
          </button>
        </div>
      )}

      <div className="flex justify-center py-1 text-texto-sec"><ArrowDown size={18} /></div>
      <Cartao className="border-l-4 border-l-amber-500">
        <label className="mb-1 flex items-center gap-1.5 text-sm font-semibold"><Target size={15} />Causa raiz</label>
        <Entrada value={d.causaRaiz} maxLength={300} disabled={somenteLeitura} placeholder={sugerida || 'A causa que, se eliminada, impede o problema de voltar'}
          onChange={(e) => mudar({ ...d, causaRaiz: e.target.value })} />
        {!somenteLeitura && sugerida && d.causaRaiz.trim() !== sugerida && (
          <button type="button" className="mt-1 text-xs text-primary hover:underline" onClick={() => mudar({ ...d, causaRaiz: sugerida })}>Usar o último porquê: “{sugerida.slice(0, 60)}”</button>
        )}
        <label className="mb-1 mt-4 block text-sm font-semibold">Contramedidas <span className="font-normal text-texto-sec">(uma por linha, viram tarefas)</span></label>
        <Texto rows={3} maxLength={2000} disabled={somenteLeitura} value={d.contramedida} placeholder={'Ex.:\nRevisar o roteiro de entregas\nTreinar a equipe de expedição'}
          onChange={(e) => mudar({ ...d, contramedida: e.target.value })} />
        {!somenteLeitura && (
          <Botao className="mt-3" disabled={!(d.causaRaiz.trim() || sugerida) || !!f.iniciativa_id} onClick={gerarPlano}>
            <ListChecks size={15} className="mr-1 inline" />{f.iniciativa_id ? 'Plano de ação já criado' : 'Criar plano de ação'}
          </Botao>
        )}
      </Cartao>
    </div>
  );
}
