/**
 * Cronograma no estilo ProjectLibre: hierarquia (EAP), duração em dias úteis,
 * antecessoras com reprogramação automática, caminho crítico e colagem do Excel.
 * Tudo aqui é puro (sem banco); a tela grava só o que mudou.
 */
import type { Acao } from '@/types/db';

export type TipoDep = 'TI' | 'II' | 'TT' | 'IT';
export interface Dep { acao_id: string; antecessora_id: string; tipo: TipoDep; defasagem_dias: number }
export type TarefaC = Pick<Acao, 'id' | 'o_que' | 'inicio' | 'fim' | 'pct_conclusao' | 'status' | 'ordem' | 'responsavel_id'>
  & { pai_id: string | null; duracao_dias: number | null; marco: boolean };

export const NOME_DEP: Record<TipoDep, string> = {
  TI: 'Término → Início', II: 'Início → Início', TT: 'Término → Término', IT: 'Início → Término',
};

// ---------------------------------------------------------------- dias úteis
const d2s = (d: Date) => d.toISOString().slice(0, 10);
const s2d = (s: string) => new Date(`${s}T12:00:00Z`);
export const ehUtil = (s: string) => { const w = s2d(s).getUTCDay(); return w !== 0 && w !== 6; };

/** Próximo dia útil a partir de `s` (o próprio, se já for útil). */
export function proximoUtil(s: string): string {
  const d = s2d(s);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d2s(d);
}
/** Anda `n` dias úteis (negativo volta). Começa do próximo dia útil quando `s` cai no fim de semana. */
export function somarUteis(s: string, n: number): string {
  const d = s2d(n >= 0 ? proximoUtil(s) : s);
  const passo = n >= 0 ? 1 : -1;
  let falta = Math.abs(n);
  while (falta > 0) {
    d.setUTCDate(d.getUTCDate() + passo);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) falta--;
  }
  return d2s(d);
}
/** Dias úteis de `a` a `b`, contando os dois (0 se b < a). */
export function uteisEntre(a: string, b: string): number {
  if (b < a) return 0;
  let n = 0; const d = s2d(a); const fim = s2d(b);
  while (d <= fim) { if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n++; d.setUTCDate(d.getUTCDate() + 1); }
  return n;
}
/** Término para uma duração em dias úteis (marco = duração 0 termina no próprio início). */
export const fimPorDuracao = (inicio: string, dur: number) => (dur <= 0 ? proximoUtil(inicio) : somarUteis(inicio, dur - 1));

/** Duração efetiva da tarefa: a informada, senão a das datas, senão 1 dia. */
export function duracaoDe(t: Pick<TarefaC, 'duracao_dias' | 'inicio' | 'fim' | 'marco'>): number {
  if (t.marco) return 0;
  if (t.duracao_dias != null) return t.duracao_dias;
  if (t.inicio && t.fim) return Math.max(1, uteisEntre(t.inicio, t.fim));
  return 1;
}

// ---------------------------------------------------------------- árvore (EAP)
export interface NoArvore<T extends TarefaC = TarefaC> {
  t: T; nivel: number; eap: string; linha: number; mae: boolean; filhos: string[]; paiId: string | null;
}
/** Ordem de tela: mãe antes das filhas, irmãs por `ordem`. Numera a EAP (1, 1.1, 1.2…) e as linhas (1..n). */
export function montarArvore<T extends TarefaC>(tarefas: T[]): NoArvore<T>[] {
  const ids = new Set(tarefas.map((t) => t.id));
  const filhosDe = new Map<string | null, T[]>();
  for (const t of tarefas) {
    const pai = t.pai_id && ids.has(t.pai_id) ? t.pai_id : null;
    (filhosDe.get(pai) ?? filhosDe.set(pai, []).get(pai)!).push(t);
  }
  for (const l of filhosDe.values()) l.sort((a, b) => a.ordem - b.ordem || a.o_que.localeCompare(b.o_que));
  const saida: NoArvore<T>[] = [];
  const visitar = (pai: string | null, nivel: number, prefixo: string, vistos: Set<string>) => {
    (filhosDe.get(pai) ?? []).forEach((t, i) => {
      if (vistos.has(t.id)) return; vistos.add(t.id);
      const eap = prefixo ? `${prefixo}.${i + 1}` : String(i + 1);
      const filhos = (filhosDe.get(t.id) ?? []).map((f) => f.id);
      saida.push({ t, nivel, eap, linha: saida.length + 1, mae: filhos.length > 0, filhos, paiId: pai });
      visitar(t.id, nivel + 1, eap, vistos);
    });
  };
  visitar(null, 0, '', new Set());
  return saida;
}

/** Folhas abaixo de uma tarefa (ela mesma, se não tiver filhas). */
function folhasDe<T extends TarefaC>(id: string, por: Map<string, NoArvore<T>>): T[] {
  const n = por.get(id); if (!n) return [];
  return n.mae ? n.filhos.flatMap((f) => folhasDe(f, por)) : [n.t];
}

/** Datas e % de uma tarefa-mãe: do primeiro início ao último término; % ponderado pela duração. */
export function resumoMae<T extends TarefaC>(id: string, por: Map<string, NoArvore<T>>) {
  const fs = folhasDe(id, por).filter((f) => f.status !== 'Cancelado');
  const inis = fs.map((f) => f.inicio).filter(Boolean) as string[];
  const fins = fs.map((f) => f.fim ?? f.inicio).filter(Boolean) as string[];
  const pesos = fs.map((f) => Math.max(1, duracaoDe(f)));
  const total = pesos.reduce((a, b) => a + b, 0);
  const pct = total ? Math.round(fs.reduce((s, f, i) => s + f.pct_conclusao * pesos[i], 0) / total) : 0;
  const inicio = inis.length ? inis.reduce((a, b) => (a < b ? a : b)) : null;
  const fim = fins.length ? fins.reduce((a, b) => (a > b ? a : b)) : null;
  return { inicio, fim, pct, duracao: inicio && fim ? uteisEntre(inicio, fim) : 0 };
}

// ---------------------------------------------------------------- reprogramação
export interface Datas { inicio: string; fim: string }

/**
 * "O mais cedo possível" (como no ProjectLibre): cada tarefa com antecessoras começa
 * na primeira data que todas as ligações permitem; a duração se mantém.
 * Tarefas concluídas e tarefas-mãe não são movidas. Devolve só as que mudaram.
 */
export function reprogramar<T extends TarefaC>(tarefas: T[], deps: Dep[], inicioProjeto?: string | null): Map<string, Datas> {
  const arv = montarArvore(tarefas);
  const por = new Map(arv.map((n) => [n.t.id, n]));
  const atual = new Map<string, T>(tarefas.map((t) => [t.id, { ...t }]));
  const porSucessora = new Map<string, Dep[]>();
  for (const d of deps) (porSucessora.get(d.acao_id) ?? porSucessora.set(d.acao_id, []).get(d.acao_id)!).push(d);

  const datasDe = (id: string): { inicio: string | null; fim: string | null } => {
    const n = por.get(id); if (!n) return { inicio: null, fim: null };
    if (n.mae) { const mapa = new Map([...por].map(([k, v]) => [k, { ...v, t: atual.get(k)! }])); return resumoMae(id, mapa); }
    const t = atual.get(id)!; return { inicio: t.inicio, fim: t.fim ?? t.inicio };
  };

  // Bellman-Ford simples: a rede é acíclica (o banco garante), então converge em ≤ n passadas.
  for (let passada = 0; passada <= tarefas.length; passada++) {
    let mudou = false;
    for (const n of arv) {
      const t = atual.get(n.t.id)!;
      const ds = porSucessora.get(t.id);
      if (n.mae || !ds?.length || t.status === 'Concluído' || t.status === 'Cancelado') continue;
      const dur = duracaoDe(t);
      let cedo: string | null = null;
      for (const d of ds) {
        const a = datasDe(d.antecessora_id);
        let ini: string | null = null;
        if (d.tipo === 'TI' && a.fim) ini = somarUteis(a.fim, 1 + d.defasagem_dias);
        if (d.tipo === 'II' && a.inicio) ini = somarUteis(a.inicio, d.defasagem_dias);
        if (d.tipo === 'TT' && a.fim) ini = somarUteis(somarUteis(a.fim, d.defasagem_dias), -Math.max(0, dur - 1));
        if (d.tipo === 'IT' && a.inicio) ini = somarUteis(somarUteis(a.inicio, d.defasagem_dias), -Math.max(0, dur - 1));
        if (ini && (!cedo || ini > cedo)) cedo = ini;
      }
      if (!cedo) continue;
      if (inicioProjeto && cedo < inicioProjeto) cedo = proximoUtil(inicioProjeto);
      cedo = proximoUtil(cedo);
      const fim = fimPorDuracao(cedo, dur);
      if (t.inicio !== cedo || t.fim !== fim) { t.inicio = cedo; t.fim = fim; mudou = true; }
    }
    if (!mudou) break;
  }
  const saida = new Map<string, Datas>();
  for (const t of tarefas) {
    const n = atual.get(t.id)!;
    if (n.inicio && n.fim && (n.inicio !== t.inicio || n.fim !== t.fim)) saida.set(t.id, { inicio: n.inicio, fim: n.fim });
  }
  return saida;
}

// ---------------------------------------------------------------- caminho crítico
/**
 * Folga total (dias úteis) de cada tarefa-folha com datas: quanto pode atrasar sem mover
 * o término do projeto. Folga ≤ 0 = caminho crítico.
 */
export function folgas<T extends TarefaC>(tarefas: T[], deps: Dep[]): Map<string, number> {
  const arv = montarArvore(tarefas);
  const folhas = arv.filter((n) => !n.mae && n.t.inicio && n.t.status !== 'Cancelado').map((n) => n.t);
  if (!folhas.length) return new Map();
  const fimProjeto = folhas.map((t) => t.fim ?? t.inicio!).reduce((a, b) => (a > b ? a : b));
  const tardeFim = new Map<string, string>(folhas.map((t) => [t.id, fimProjeto]));
  const ids = new Set(folhas.map((t) => t.id));
  const ds = deps.filter((d) => ids.has(d.acao_id) && ids.has(d.antecessora_id));
  const t2 = new Map(folhas.map((t) => [t.id, t]));
  for (let passada = 0; passada <= folhas.length; passada++) {
    let mudou = false;
    for (const d of ds) {
      const suc = t2.get(d.acao_id)!, ant = t2.get(d.antecessora_id)!;
      const durS = duracaoDe(suc), durA = duracaoDe(ant);
      const tfS = tardeFim.get(suc.id)!;
      const tiS = somarUteis(tfS, -Math.max(0, durS - 1));
      let lim: string;
      if (d.tipo === 'TI') lim = somarUteis(tiS, -(1 + d.defasagem_dias));
      else if (d.tipo === 'II') lim = somarUteis(somarUteis(tiS, -d.defasagem_dias), Math.max(0, durA - 1));
      else if (d.tipo === 'TT') lim = somarUteis(tfS, -d.defasagem_dias);
      else lim = somarUteis(somarUteis(tfS, -d.defasagem_dias), Math.max(0, durA - 1));
      if (lim < tardeFim.get(ant.id)!) { tardeFim.set(ant.id, lim); mudou = true; }
    }
    if (!mudou) break;
  }
  const r = new Map<string, number>();
  for (const t of folhas) {
    const fim = t.fim ?? t.inicio!; const tf = tardeFim.get(t.id)!;
    r.set(t.id, tf >= fim ? uteisEntre(fim, tf) - 1 : -(uteisEntre(tf, fim) - 1));
  }
  return r;
}

// ---------------------------------------------------------------- texto das antecessoras
/** "3;5TI+2;7II-1" ↔ ligações. Os números são as linhas da grade. */
export function formatarAntecessoras(id: string, deps: Dep[], linhaDe: (id: string) => number | undefined): string {
  return deps.filter((d) => d.acao_id === id).map((d) => {
    const l = linhaDe(d.antecessora_id); if (!l) return '';
    const tipo = d.tipo === 'TI' && !d.defasagem_dias ? '' : d.tipo;
    const def = d.defasagem_dias ? (d.defasagem_dias > 0 ? `+${d.defasagem_dias}` : String(d.defasagem_dias)) : '';
    return `${l}${tipo}${def}`;
  }).filter(Boolean).sort((a, b) => parseInt(a) - parseInt(b)).join(';');
}
export function lerAntecessoras(texto: string): { linha: number; tipo: TipoDep; defasagem: number }[] | string {
  const partes = texto.split(/[;,]/).map((s) => s.trim().toUpperCase()).filter(Boolean);
  const r: { linha: number; tipo: TipoDep; defasagem: number }[] = [];
  for (const p of partes) {
    const m = /^(\d+)\s*(TI|II|TT|IT|FS|SS|FF|SF)?\s*([+-]\s*\d+)?\s*(D|DIAS?)?$/.exec(p);
    if (!m) return `Não entendi "${p}". Use o número da linha, ex.: 3 ou 3TI+2.`;
    const mapa: Record<string, TipoDep> = { FS: 'TI', SS: 'II', FF: 'TT', SF: 'IT' };
    const tipo = (mapa[m[2] ?? ''] ?? m[2] ?? 'TI') as TipoDep;
    r.push({ linha: Number(m[1]), tipo, defasagem: m[3] ? Number(m[3].replace(/\s/g, '')) : 0 });
  }
  return r;
}

// ---------------------------------------------------------------- colar do Excel
export interface LinhaColada {
  nivel: number; nome: string; duracao: number | null; inicio: string | null; fim: string | null;
  responsavel: string | null; antecessoras: string | null; pct: number | null; marco: boolean;
}
const sem = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
const COLUNAS: [keyof LinhaColada | 'eap', RegExp][] = [
  ['eap', /^(eap|edt|wbs|n[ºo°]?|#|id|item|nivel)$/],
  ['nome', /^(nome|tarefa|nome da tarefa|atividade|o que|descricao|acao|task name|name)/],
  ['duracao', /^(duracao|dur|duration)/],
  ['inicio', /^(inicio|comeco|data inicio|start)/],
  ['fim', /^(termino|fim|prazo|data fim|conclusao prevista|finish|end)/],
  ['responsavel', /^(responsavel|recursos?|nomes dos recursos|quem|resource)/],
  ['antecessoras', /^(antecessoras?|predecessoras?|dependencias?|predecessors?)/],
  ['pct', /^(%|% concl|% conclusao|% concluido|percentual|progresso|% complete)/],
];

/** Data em dd/mm/aaaa, dd/mm/aa, aaaa-mm-dd ou "seg 05/01/27". */
export function lerData(v: string): string | null {
  const s = v.trim().replace(/^[a-zçáéíóú]{3}\.?\s+/i, '');
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s);
  if (!m) return null;
  const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return Number.isNaN(s2d(d).getTime()) ? null : d;
}

/**
 * Texto copiado de uma planilha (colunas separadas por TAB). Aceita cabeçalho
 * ou não (sem cabeçalho: nome, duração, início, término, responsável).
 * Nível pela coluna EAP (1.2.1) ou pelos espaços à esquerda do nome (2 por nível).
 */
export function lerColagem(texto: string): LinhaColada[] {
  const linhas = texto.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (!linhas.length) return [];
  const cab = linhas[0].split('\t').map(sem);
  const idx = new Map<string, number>();
  cab.forEach((c, i) => { const col = COLUNAS.find(([, re]) => re.test(c)); if (col && !idx.has(col[0])) idx.set(col[0], i); });
  const temCab = idx.has('nome');
  if (!temCab) ['nome', 'duracao', 'inicio', 'fim', 'responsavel'].forEach((k, i) => idx.set(k, i));
  const corpo = temCab ? linhas.slice(1) : linhas;
  const pega = (cs: string[], k: string) => { const i = idx.get(k); return i == null ? '' : (cs[i] ?? ''); };
  return corpo.map((l) => {
    const cs = l.split('\t');
    const bruto = pega(cs, 'nome');
    const eap = pega(cs, 'eap').trim();
    const nivel = /^\d+(\.\d+)*$/.test(eap) ? eap.split('.').length - 1 : Math.floor((bruto.length - bruto.trimStart().length) / 2);
    const durTxt = sem(pega(cs, 'duracao'));
    const dur = /^(\d+(?:[.,]\d+)?)/.exec(durTxt);
    const pctTxt = /(\d+(?:[.,]\d+)?)/.exec(pega(cs, 'pct'));
    const duracao = dur ? Math.round(Number(dur[1].replace(',', '.')) * (/sem/.test(durTxt) ? 5 : 1)) : null;
    return {
      nivel: Math.min(5, nivel), nome: bruto.trim().slice(0, 500), duracao,
      inicio: lerData(pega(cs, 'inicio')), fim: lerData(pega(cs, 'fim')),
      responsavel: pega(cs, 'responsavel').trim() || null, antecessoras: pega(cs, 'antecessoras').trim() || null,
      pct: pctTxt ? Math.min(100, Math.max(0, Math.round(Number(pctTxt[1].replace(',', '.')) * (/^0[.,]\d+$/.test(pctTxt[1]) ? 100 : 1)))) : null,
      marco: duracao === 0,
    };
  }).filter((l) => l.nome);
}

// ---------------------------------------------------------------- uso de recursos
/** Dias úteis de trabalho por pessoa em cada semana (segunda-feira como chave). */
export function usoPorSemana<T extends TarefaC>(tarefas: T[], semanas: string[]): Map<string, number[]> {
  const r = new Map<string, number[]>();
  for (const t of tarefas) {
    if (!t.responsavel_id || !t.inicio || t.status === 'Cancelado') continue;
    const fim = t.fim ?? t.inicio;
    const linha = r.get(t.responsavel_id) ?? r.set(t.responsavel_id, semanas.map(() => 0)).get(t.responsavel_id)!;
    semanas.forEach((seg, i) => {
      const sex = somarUteis(seg, 4);
      const a = t.inicio! > seg ? t.inicio! : seg, b = fim < sex ? fim : sex;
      if (a <= b) linha[i] += uteisEntre(a, b);
    });
  }
  return r;
}
/** Segunda-feira da semana de `s`. */
export function segundaDe(s: string): string {
  const d = s2d(s); const w = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - ((w + 6) % 7));
  return d2s(d);
}
