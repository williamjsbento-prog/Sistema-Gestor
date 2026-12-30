/** Setores e subclassificações (árvore de até 4 níveis, igual à regra do banco em 0008). */
import type { Setor } from '@/types/db';

export const MAX_NIVEIS_SETOR = 4;
type S = Pick<Setor, 'id' | 'nome' | 'pai_id'>;

/** O setor e tudo que está abaixo dele. */
export function setorEDescendentes(setores: Pick<Setor, 'id' | 'pai_id'>[], id: string | null): string[] {
  if (!id) return [];
  const out = [id];
  for (let i = 0; i < out.length && i < 500; i++) for (const s of setores) if (s.pai_id === out[i] && !out.includes(s.id)) out.push(s.id);
  return out;
}

/** "Operações › Logística › Expedição" */
export function caminhoSetor(setores: S[], id: string | null, sep = ' › '): string {
  const nomes: string[] = []; let atual = setores.find((s) => s.id === id); let guarda = 0;
  while (atual && guarda++ < 10) { nomes.unshift(atual.nome); atual = setores.find((s) => s.id === atual!.pai_id); }
  return nomes.join(sep);
}

/** Lista em ordem de árvore (pai, depois filhos em ordem alfabética), com o nível de cada um. */
export function arvoreSetores<T extends S>(setores: T[]): (T & { nivel: number; temFilhos: boolean })[] {
  const ids = new Set(setores.map((s) => s.id));
  const filhos = (pai: string | null) => setores.filter((s) => (pai === null ? !s.pai_id || !ids.has(s.pai_id) : s.pai_id === pai))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const out: (T & { nivel: number; temFilhos: boolean })[] = [];
  const visitar = (pai: string | null, nivel: number) => {
    for (const s of filhos(pai)) {
      if (out.some((o) => o.id === s.id)) continue;
      out.push({ ...s, nivel, temFilhos: setores.some((x) => x.pai_id === s.id) });
      if (nivel < 10) visitar(s.id, nivel + 1);
    }
  };
  visitar(null, 0);
  return out;
}

/** Profundidade (1 = setor principal). */
export function nivelSetor(setores: S[], id: string): number {
  let n = 0; let atual = setores.find((s) => s.id === id);
  while (atual && n < 10) { n++; atual = setores.find((s) => s.id === atual!.pai_id); }
  return n;
}
/** Altura da subárvore abaixo do setor (0 = sem filhos). */
function alturaAbaixo(setores: S[], id: string, prof = 0): number {
  if (prof > 10) return prof;
  const f = setores.filter((s) => s.pai_id === id);
  return f.length ? 1 + Math.max(...f.map((x) => alturaAbaixo(setores, x.id, prof + 1))) : 0;
}

/** Pode mover `id` para dentro de `novoPai`? Devolve o motivo quando não pode. */
export function motivoNaoMover(setores: S[], id: string, novoPai: string | null): string | null {
  if (!novoPai) return null;
  if (setorEDescendentes(setores, id).includes(novoPai)) return 'Um setor não pode ficar dentro dele mesmo.';
  if (nivelSetor(setores, novoPai) + 1 + alturaAbaixo(setores, id) > MAX_NIVEIS_SETOR) return `Use no máximo ${MAX_NIVEIS_SETOR} níveis.`;
  return null;
}
