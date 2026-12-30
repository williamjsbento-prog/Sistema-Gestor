import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { Botao, Cadeado, CampoLinha, Cartao, Entrada, TextoSalvo, useAviso } from '@/components/ui';
import { podeEditarEstrategia } from '@/domain/permissions';
import { temRecurso } from '@/domain/planos';
import type { Identidade as TIdentidade } from '@/types/db';

const DICAS: Record<'missao' | 'visao' | 'proposito', { titulo: string; dica: string; exemplo: string }> = {
  missao: { titulo: 'Missão', dica: 'Por que a empresa existe e o que faz, para quem.', exemplo: 'Ex.: Cuidar da saúde das famílias da região com atendimento próximo e humano.' },
  visao: { titulo: 'Visão', dica: 'Onde a empresa quer chegar, com prazo.', exemplo: 'Ex.: Ser a referência em atendimento da região até 2030.' },
  proposito: { titulo: 'Propósito', dica: 'O impacto que a empresa quer deixar no mundo.', exemplo: 'Ex.: Fazer as pessoas viverem mais e melhor.' },
};

/** Missão, Visão, Propósito e Valores. Todos veem; só o Administrador edita (igual à RLS). */
export function Identidade() {
  const { eu, empresa, plano } = useEu();
  const ident = useTabela('identidade', { empresa_id: empresa.id }).dados[0] ?? null;
  const { dados: brutos } = useTabela('valores');
  const valores = [...brutos].sort((a, b) => a.ordem - b.ordem);
  const { salvo, erro } = useAviso();
  const editar = podeEditarEstrategia(eu);
  const [novo, setNovo] = useState('');

  const salvarTexto = async (campo: keyof Omit<TIdentidade, 'empresa_id'>, v: string) => {
    const valor = v.trim() || null;
    if (ident) await store.atualizar('identidade', { empresa_id: empresa.id }, { [campo]: valor });
    else await store.inserir('identidade', { [campo]: valor });
  };
  const addValor = async () => {
    const nome = novo.trim(); if (!nome) return;
    try { await store.inserir('valores', { nome, ordem: (valores.at(-1)?.ordem ?? -1) + 1 }); setNovo(''); salvo(); }
    catch (e) { erro((e as Error).message); }
  };
  const mover = async (i: number, d: -1 | 1) => {
    const a = valores[i], b = valores[i + d]; if (!a || !b) return;
    try {
      // Reescreve a ordem toda (0, 1, 2…) para não depender de valores antigos repetidos.
      const nova = [...valores]; nova[i] = b; nova[i + d] = a;
      await Promise.all(nova.map((v, j) => (v.ordem !== j ? store.atualizar('valores', { id: v.id }, { ordem: j }) : null)));
    } catch (e) { erro((e as Error).message); }
  };

  const bloco = (campo: 'missao' | 'visao' | 'proposito') => (
    <Cartao key={campo} className={campo === 'proposito' ? 'md:col-span-2' : ''}>
      <p className="text-sm font-semibold text-primary">{DICAS[campo].titulo}</p>
      <p className="mb-2 text-xs text-texto-sec">{DICAS[campo].dica}</p>
      {editar ? <TextoSalvo valor={ident?.[campo] ?? ''} placeholder={DICAS[campo].exemplo} salvar={(v) => salvarTexto(campo, v)} />
        : <p className="whitespace-pre-wrap">{ident?.[campo] || <span className="text-texto-sec">Ainda não definida.</span>}</p>}
    </Cartao>
  );

  return (
    <div className="space-y-4">
      {!editar && <p className="text-xs text-texto-sec">Só o Administrador edita a identidade da empresa.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {bloco('missao')}
        {bloco('visao')}
        {temRecurso(plano, 'proposito') ? bloco('proposito')
          : <div className="md:col-span-2"><p className="mb-1 text-sm font-semibold text-primary">Propósito</p><Cadeado travado /></div>}
      </div>

      <Cartao>
        <p className="text-sm font-semibold text-primary">Valores</p>
        <p className="mb-3 text-xs text-texto-sec">Os princípios que guiam as decisões. Use as setas para pôr em ordem de importância.</p>
        {valores.length === 0 && !editar && <p className="text-sm text-texto-sec">Nenhum valor cadastrado.</p>}
        <ol className="space-y-2">
          {valores.map((v, i) => (
            <li key={v.id} className="group flex items-start gap-3 rounded-lg border border-borda p-2.5">
              <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-lavanda text-xs font-semibold text-primary">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <CampoLinha valor={v.nome} desabilitado={!editar} className="font-medium"
                  salvar={async (s) => { if (!s.trim()) throw new Error('O valor precisa de um nome.'); await store.atualizar('valores', { id: v.id }, { nome: s.trim() }); }} />
                <CampoLinha valor={v.descricao} desabilitado={!editar} placeholder="O que isso significa no dia a dia (opcional)" className="text-texto-sec"
                  salvar={(s) => store.atualizar('valores', { id: v.id }, { descricao: s.trim() || null })} />
              </div>
              {editar && (
                <div className="flex shrink-0 items-center gap-0.5 text-texto-sec">
                  <button aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)} className="rounded p-1 hover:bg-lavanda hover:text-primary disabled:opacity-30"><ArrowUp size={15} /></button>
                  <button aria-label="Descer" disabled={i === valores.length - 1} onClick={() => mover(i, 1)} className="rounded p-1 hover:bg-lavanda hover:text-primary disabled:opacity-30"><ArrowDown size={15} /></button>
                  <button aria-label={`Excluir ${v.nome}`} onClick={() => confirm(`Excluir o valor "${v.nome}"?`) && store.remover('valores', { id: v.id }).catch((e) => erro(e.message))}
                    className="rounded p-1 hover:text-farol-vermelho"><Trash2 size={15} /></button>
                </div>
              )}
            </li>
          ))}
        </ol>
        {editar && (
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); addValor(); }}>
            <Entrada value={novo} maxLength={80} onChange={(e) => setNovo(e.target.value)} placeholder="Novo valor (ex.: Respeito, Inovação, Transparência)" />
            <Botao type="submit" variante="secundario" disabled={!novo.trim()}><Plus size={16} /> Adicionar</Botao>
          </form>
        )}
      </Cartao>
    </div>
  );
}
