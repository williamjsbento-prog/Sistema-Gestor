import { useCallback, useMemo } from 'react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { useAviso } from '@/components/ui';
import { hojeISO } from '@/domain/calc';
import {
  duracaoDe, fimPorDuracao, folgas, formatarAntecessoras, lerAntecessoras, montarArvore, proximoUtil, reprogramar,
  resumoMae, uteisEntre, type Dep, type LinhaColada, type NoArvore,
} from '@/domain/cronograma';
import { podeEditarIniciativa } from '@/domain/permissions';
import { store } from '@/store';
import { textoErro } from '../dados';
import type { Acao, Iniciativa } from '@/types/db';

export interface LinhaCrono {
  no: NoArvore<Acao>; inicio: string | null; fim: string | null; pct: number; duracao: number; folga: number | undefined;
  antecessoras: string;
}

/** Dados e operações do cronograma de um projeto/plano. Toda mudança de data reprograma as sucessoras. */
export function useCronograma(ini: Iniciativa) {
  const { eu } = useEu();
  const { erro, salvo } = useAviso();
  const { dados: acoes, carregando } = useTabela('acoes', { iniciativa_id: ini.id });
  const { dados: todasDeps } = useTabela('acao_dependencias');
  const pode = podeEditarIniciativa(eu, ini);

  const ids = useMemo(() => new Set(acoes.map((a) => a.id)), [acoes]);
  const deps: Dep[] = useMemo(() => todasDeps.filter((d) => ids.has(d.acao_id)), [todasDeps, ids]);
  const arv = useMemo(() => montarArvore(acoes), [acoes]);
  const por = useMemo(() => new Map(arv.map((n) => [n.t.id, n])), [arv]);
  const fol = useMemo(() => folgas(acoes, deps), [acoes, deps]);
  const linhaDe = useCallback((id: string) => por.get(id)?.linha, [por]);

  const linhas: LinhaCrono[] = useMemo(() => arv.map((no) => {
    const base = no.mae ? resumoMae(no.t.id, por) : null;
    const inicio = base ? base.inicio : no.t.inicio, fim = base ? base.fim : (no.t.fim ?? no.t.inicio);
    return {
      no, inicio, fim, pct: base ? base.pct : no.t.pct_conclusao, duracao: base ? base.duracao : duracaoDe(no.t),
      folga: fol.get(no.t.id), antecessoras: formatarAntecessoras(no.t.id, deps, linhaDe),
    };
  }), [arv, por, fol, deps, linhaDe]);

  /** Grava nas tarefas-mãe as datas e o % das filhas (para listas, quadro e painel). */
  const sincronizarMaes = useCallback(async (lista: Acao[]) => {
    const arvore = montarArvore(lista);
    const mapa = new Map(arvore.map((n) => [n.t.id, n]));
    for (const n of arvore) {
      if (!n.mae) continue;
      const r = resumoMae(n.t.id, mapa);
      const status = r.pct >= 100 ? 'Concluído' : r.pct > 0 ? 'Em Andamento' : 'Não Iniciado';
      if (n.t.inicio !== r.inicio || n.t.fim !== r.fim || n.t.pct_conclusao !== r.pct || n.t.status !== status) {
        await store.atualizar('acoes', { id: n.t.id }, { inicio: r.inicio, fim: r.fim, pct_conclusao: r.pct, status, duracao_dias: null });
      }
    }
  }, []);

  /** Grava as datas que a reprogramação mudou (com as alterações pendentes aplicadas antes). */
  const aplicar = useCallback(async (pendentes: Map<string, Partial<Acao>>, novasDeps = deps) => {
    const simuladas = acoes.map((a) => ({ ...a, ...(pendentes.get(a.id) ?? {}) }));
    const mov = reprogramar(simuladas, novasDeps, ini.inicio);
    const tudo = new Map(pendentes);
    for (const [id, d] of mov) tudo.set(id, { ...(tudo.get(id) ?? {}), ...d });
    for (const [id, patch] of tudo) await store.atualizar('acoes', { id }, patch);
    await sincronizarMaes(simuladas.map((a) => ({ ...a, ...(mov.get(a.id) ?? {}) })));
    return mov.size;
  }, [acoes, deps, ini.inicio]);

  const executar = useCallback(async (fn: () => Promise<unknown>, msg?: string) => {
    try { await fn(); if (msg !== '') salvo(); } catch (e) { erro(textoErro(e)); }
  }, [erro, salvo]);

  /** Editar duração, início ou término mantendo as três coerentes (dias úteis). */
  const editarDatas = (a: Acao, campo: 'duracao' | 'inicio' | 'fim', valor: string) => executar(async () => {
    const dur = duracaoDe(a);
    let patch: Partial<Acao> = {};
    if (campo === 'duracao') {
      const d = Math.max(0, Math.min(3650, Math.round(Number(valor.replace(/[^\d.,]/g, '').replace(',', '.')) || 0)));
      const inicio = a.inicio ?? proximoUtil(ini.inicio ?? hojeISO());
      patch = { duracao_dias: d, marco: d === 0, inicio, fim: fimPorDuracao(inicio, d) };
    } else if (campo === 'inicio') {
      if (!valor) { patch = { inicio: null, fim: null }; } else { const i = proximoUtil(valor); patch = { inicio: i, fim: fimPorDuracao(i, dur), duracao_dias: dur }; }
    } else {
      if (!valor) patch = { fim: null };
      else {
        const inicio = a.inicio && a.inicio <= valor ? a.inicio : valor;
        const d = uteisEntre(inicio, valor);
        patch = { inicio, fim: valor, duracao_dias: a.marco ? 0 : Math.max(1, d) };
      }
    }
    await aplicar(new Map([[a.id, patch]]));
  });

  /** Antecessoras pelo texto "3;5TI+2". */
  const editarAntecessoras = (a: Acao, texto: string) => executar(async () => {
    const lido = lerAntecessoras(texto);
    if (typeof lido === 'string') throw new Error(lido);
    const porLinha = new Map(arv.map((n) => [n.linha, n.t.id]));
    const novas: Dep[] = [];
    for (const l of lido) {
      const id = porLinha.get(l.linha);
      if (!id) throw new Error(`Não existe a linha ${l.linha}.`);
      if (id === a.id) throw new Error('A tarefa não pode depender dela mesma.');
      novas.push({ acao_id: a.id, antecessora_id: id, tipo: l.tipo, defasagem_dias: l.defasagem });
    }
    const atuais = todasDeps.filter((d) => d.acao_id === a.id);
    for (const d of atuais) if (!novas.some((n) => n.antecessora_id === d.antecessora_id)) await store.remover('acao_dependencias', { id: d.id });
    for (const n of novas) {
      const ex = atuais.find((d) => d.antecessora_id === n.antecessora_id);
      if (!ex) await store.inserir('acao_dependencias', n);
      else if (ex.tipo !== n.tipo || ex.defasagem_dias !== n.defasagem_dias) await store.atualizar('acao_dependencias', { id: ex.id }, { tipo: n.tipo, defasagem_dias: n.defasagem_dias });
    }
    await aplicar(new Map(), [...deps.filter((d) => d.acao_id !== a.id), ...novas]);
  });

  const irmas = (paiId: string | null) => arv.filter((n) => n.paiId === paiId).map((n) => n.t);
  const renumerar = async (lista: Acao[]) => { for (const [i, t] of lista.entries()) if (t.ordem !== i) await store.atualizar('acoes', { id: t.id }, { ordem: i }); };

  /** Recuar (vira subtarefa da tarefa de cima) — Tab no ProjectLibre. */
  const recuar = (a: Acao) => executar(async () => {
    const no = por.get(a.id)!; const lista = irmas(no.paiId); const i = lista.findIndex((t) => t.id === a.id);
    if (i <= 0) throw new Error('Não há tarefa acima no mesmo nível para virar a tarefa-mãe.');
    const mae = lista[i - 1];
    if (no.nivel >= 5) throw new Error('Use no máximo 6 níveis.');
    await store.atualizar('acoes', { id: a.id }, { pai_id: mae.id, ordem: 1e6 });
    await renumerar([...irmas(mae.id), { ...a, ordem: 1e6 }]);
    await aplicar(new Map());
  });
  /** Avançar (sobe um nível) — Shift+Tab. */
  const avancar = (a: Acao) => executar(async () => {
    const no = por.get(a.id)!; if (!no.paiId) return;
    const mae = por.get(no.paiId)!; const lista = irmas(mae.paiId).filter((t) => t.id !== a.id);
    const pos = lista.findIndex((t) => t.id === mae.t.id) + 1;
    lista.splice(pos, 0, a);
    await store.atualizar('acoes', { id: a.id }, { pai_id: mae.paiId });
    await renumerar(lista.map((t) => (t.id === a.id ? { ...t, ordem: -1 } : t)));
    await sincronizarMaes(await store.listar('acoes', { iniciativa_id: ini.id }));
  });
  const mover = (a: Acao, passo: -1 | 1) => executar(async () => {
    const no = por.get(a.id)!; const lista = irmas(no.paiId); const i = lista.findIndex((t) => t.id === a.id); const j = i + passo;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    await renumerar(lista.map((t, k) => ({ ...t, ordem: t.ordem === k ? -1 : t.ordem })));
  });

  /** Nova tarefa logo abaixo de `depois` (mesmo nível), ou no fim. */
  const nova = (nome: string, depois?: Acao | null) => executar(async () => {
    const paiId = depois ? por.get(depois.id)!.paiId : null;
    const lista = irmas(paiId);
    const inicio = proximoUtil(depois?.fim ? depois.fim : ini.inicio ?? hojeISO());
    const t = await store.inserir('acoes', {
      iniciativa_id: ini.id, o_que: nome.trim().slice(0, 500) || 'Nova tarefa', pai_id: paiId, duracao_dias: 1,
      inicio, fim: inicio, responsavel_id: null, ordem: lista.length,
    });
    if (depois) {
      const i = lista.findIndex((x) => x.id === depois.id);
      lista.splice(i + 1, 0, t);
      await renumerar(lista.map((x) => (x.id === t.id ? { ...x, ordem: -1 } : x)));
    }
  });

  const excluir = (a: Acao) => executar(async () => { await store.remover('acoes', { id: a.id }); await aplicar(new Map()); });

  /** Importa linhas coladas do Excel: cria a hierarquia, liga antecessoras (pelos números das linhas coladas) e reprograma. */
  const importar = async (linhas: LinhaColada[], pessoas: { id: string; nome: string }[]) => {
    const base = Math.max(-1, ...arv.filter((n) => !n.paiId).map((n) => n.t.ordem)) + 1;
    const pilha: { nivel: number; id: string }[] = [];
    const criadas: { id: string; linha: LinhaColada }[] = [];
    const contagem = new Map<string | null, number>();
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
    for (const l of linhas) {
      while (pilha.length && pilha[pilha.length - 1].nivel >= l.nivel) pilha.pop();
      const paiId = pilha.length ? pilha[pilha.length - 1].id : null;
      const ordem = (contagem.get(paiId) ?? (paiId ? 0 : base)); contagem.set(paiId, ordem + 1);
      const dur = l.marco ? 0 : l.duracao ?? (l.inicio && l.fim ? Math.max(1, uteisEntre(l.inicio, l.fim)) : 1);
      const inicio = l.inicio ? proximoUtil(l.inicio) : proximoUtil(ini.inicio ?? hojeISO());
      const resp = l.responsavel ? pessoas.find((p) => norm(p.nome) === norm(l.responsavel!) || norm(p.nome).startsWith(norm(l.responsavel!) + ' ')) : undefined;
      const pct = l.pct ?? 0;
      const t = await store.inserir('acoes', {
        iniciativa_id: ini.id, o_que: l.nome, pai_id: paiId, ordem, duracao_dias: dur, marco: dur === 0,
        inicio, fim: l.fim && !l.duracao ? l.fim : fimPorDuracao(inicio, dur), responsavel_id: resp?.id ?? null,
        pct_conclusao: pct, status: pct >= 100 ? 'Concluído' : pct > 0 ? 'Em Andamento' : 'Não Iniciado',
      });
      criadas.push({ id: t.id, linha: l });
      pilha.push({ nivel: l.nivel, id: t.id });
    }
    const novas: Dep[] = [];
    for (const [i, c] of criadas.entries()) {
      if (!c.linha.antecessoras) continue;
      const lido = lerAntecessoras(c.linha.antecessoras);
      if (typeof lido === 'string') continue;
      for (const l of lido) {
        const ant = criadas[l.linha - 1];
        if (!ant || ant.id === c.id || l.linha - 1 === i) continue;
        const d = { acao_id: c.id, antecessora_id: ant.id, tipo: l.tipo, defasagem_dias: l.defasagem };
        await store.inserir('acao_dependencias', d).then(() => novas.push(d)).catch(() => undefined);
      }
    }
    // Reprograma com o que acabou de ser criado (os hooks ainda não recarregaram).
    const agora = await store.listar('acoes', { iniciativa_id: ini.id });
    const mov = reprogramar(agora, [...deps, ...novas], ini.inicio);
    for (const [id, d] of mov) await store.atualizar('acoes', { id }, d);
    await sincronizarMaes(agora.map((a) => ({ ...a, ...(mov.get(a.id) ?? {}) })));
    return criadas.length;
  };

  return { carregando, pode, acoes, deps, arv, por, linhas, linhaDe, editarDatas, editarAntecessoras, recuar, avancar, mover, nova, excluir, importar, executar };
}
