import type { Tabela } from '@/types/db';

/** Avisa as telas que uma tabela mudou, para recarregarem. */
type Ouvinte = (t: Tabela) => void;
const ouvintes = new Set<Ouvinte>();
export const aoMudarTabela = (cb: Ouvinte) => { ouvintes.add(cb); return () => { ouvintes.delete(cb); }; };
export const avisarMudanca = (t: Tabela) => ouvintes.forEach((cb) => cb(t));
