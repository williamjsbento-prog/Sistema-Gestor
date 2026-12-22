/** Código da empresa e nome de usuário (mesmas regras do banco, em 0006_login_empresa.sql). */
export const RE_CODIGO = /^[a-z0-9][a-z0-9-]{2,29}$/;
export const RE_LOGIN = /^[a-z0-9][a-z0-9._-]{1,39}$/;

const semAcento = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** "Ação & Cia Ltda" → "acao-cia-ltda" */
export function codigoDe(nome: string): string {
  return semAcento(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
}
/** "Joana Silva" → "joana.silva"; "ana@x.com" → "ana" */
export function loginDe(texto: string): string {
  const base = semAcento(texto.split('@')[0]).trim().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');
  return base.replace(/^[._-]+/, '').slice(0, 40);
}

/** Empresas usadas neste navegador (para o seletor do login). Só código e nome; nada sensível. */
export interface EmpresaLembrada { codigo: string; nome: string }
const K = 'gestor:empresas-lembradas';
export function empresasLembradas(): EmpresaLembrada[] {
  try { return (JSON.parse(localStorage.getItem(K) ?? '[]') as EmpresaLembrada[]).filter((e) => RE_CODIGO.test(e.codigo)).slice(0, 8); }
  catch { return []; }
}
export function lembrarEmpresa(e: EmpresaLembrada) {
  localStorage.setItem(K, JSON.stringify([e, ...empresasLembradas().filter((x) => x.codigo !== e.codigo)].slice(0, 8)));
}
export function esquecerEmpresa(codigo: string) {
  localStorage.setItem(K, JSON.stringify(empresasLembradas().filter((x) => x.codigo !== codigo)));
}
