/**
 * Regras calculadas do Gestor — funções puras, nunca digitadas pelo usuário.
 * Toda data é ISO 'aaaa-mm-dd' (comparação de string == comparação de data).
 * `hoje` é sempre parâmetro, para os testes serem determinísticos.
 */
import type {
  Acao, AcaoStatus, FinLancamento, Iniciativa, Kpi, KpiLancamento, NivelAB, NotasMatriz, PesosMatriz, Unidade,
} from '@/types/db';

// ---------- Datas ----------
export function hojeISO(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function diasEntre(a: string, b: string): number {
  const ms = Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z');
  return Math.round(ms / 86_400_000);
}

// ---------- Ações ----------
export type StatusPrazoAcao = 'Cancelada' | 'Dentro Previsto' | 'Fora Previsto';
type AcaoCalc = Pick<Acao, 'status' | 'pct_conclusao' | 'fim' | 'inicio'>;

/** Ações válidas = não canceladas. Todo cálculo usa só as válidas. */
export function acoesValidas<T extends { status: AcaoStatus }>(acoes: T[]): T[] {
  return acoes.filter((a) => a.status !== 'Cancelado');
}

export function statusPrazoAcao(a: AcaoCalc, hoje: string): StatusPrazoAcao {
  if (a.status === 'Cancelado') return 'Cancelada';
  if (a.pct_conclusao >= 100) return 'Dentro Previsto';
  if (a.fim && a.fim >= hoje) return 'Dentro Previsto';
  return 'Fora Previsto';
}

/** Dias de atraso de uma ação "Fora Previsto" (0 nas demais). */
export function diasAtraso(a: AcaoCalc, hoje: string): number {
  if (statusPrazoAcao(a, hoje) !== 'Fora Previsto' || !a.fim) return 0;
  return Math.max(0, diasEntre(a.fim, hoje));
}

// ---------- Iniciativas (planos, projetos, rotinas) ----------
export type StatusIniciativa = 'Finalizado' | 'Em Aberto' | 'Rascunho' | 'Cancelado';
export type StatusPrazoIniciativa = 'Finalizado' | 'Em Dia' | 'Atrasado';

/** Média do % das ações válidas (0 se não houver). */
export function pctConclusao(acoes: AcaoCalc[]): number {
  const v = acoesValidas(acoes);
  if (!v.length) return 0;
  return Math.round(v.reduce((s, a) => s + a.pct_conclusao, 0) / v.length);
}

/** Válidas "Fora Previsto" ÷ válidas, em % (máx. 100). */
export function pctAtraso(acoes: AcaoCalc[], hoje: string): number {
  const v = acoesValidas(acoes);
  if (!v.length) return 0;
  const fora = v.filter((a) => statusPrazoAcao(a, hoje) === 'Fora Previsto').length;
  return Math.min(100, Math.round((fora / v.length) * 100));
}

export function statusIniciativa(ini: Pick<Iniciativa, 'status_manual'>, acoes: AcaoCalc[]): StatusIniciativa {
  if (ini.status_manual === 'rascunho') return 'Rascunho';
  if (ini.status_manual === 'cancelado') return 'Cancelado';
  return pctConclusao(acoes) >= 100 ? 'Finalizado' : 'Em Aberto';
}

/** Menor início das ações da própria iniciativa. */
export function inicioIniciativa(acoes: AcaoCalc[]): string | null {
  const ds = acoes.map((a) => a.inicio).filter(Boolean) as string[];
  return ds.length ? ds.reduce((m, d) => (d < m ? d : m)) : null;
}
/** Maior fim das ações da própria iniciativa. */
export function terminoIniciativa(acoes: AcaoCalc[]): string | null {
  const ds = acoes.map((a) => a.fim).filter(Boolean) as string[];
  return ds.length ? ds.reduce((m, d) => (d > m ? d : m)) : null;
}
export function duracaoDias(acoes: AcaoCalc[]): number | null {
  const i = inicioIniciativa(acoes), t = terminoIniciativa(acoes);
  return i && t ? diasEntre(i, t) : null;
}

export function statusPrazoIniciativa(acoes: AcaoCalc[], hoje: string): StatusPrazoIniciativa {
  if (pctConclusao(acoes) >= 100) return 'Finalizado';
  const t = terminoIniciativa(acoes);
  if (!t || t >= hoje) return 'Em Dia';
  return 'Atrasado';
}

export interface ResumoIniciativa {
  pct: number; pctAtraso: number; status: StatusIniciativa; prazo: StatusPrazoIniciativa;
  inicio: string | null; termino: string | null; duracao: number | null;
  nAcoes: number; atrasadas: number; concluidas: number; emAberto: number;
}
/** Tudo o que as listas de planos e projetos mostram, num só cálculo. */
export function resumoIniciativa(ini: Pick<Iniciativa, 'status_manual'>, acoes: AcaoCalc[], hoje: string): ResumoIniciativa {
  const v = acoesValidas(acoes);
  return {
    pct: pctConclusao(acoes),
    pctAtraso: pctAtraso(acoes, hoje),
    status: statusIniciativa(ini, acoes),
    prazo: statusPrazoIniciativa(acoes, hoje),
    inicio: inicioIniciativa(acoes),
    termino: terminoIniciativa(acoes),
    duracao: duracaoDias(acoes),
    nAcoes: v.length,
    atrasadas: v.filter((a) => statusPrazoAcao(a, hoje) === 'Fora Previsto').length,
    concluidas: v.filter((a) => a.status === 'Concluído' || a.pct_conclusao >= 100).length,
    emAberto: v.filter((a) => a.status !== 'Concluído' && a.pct_conclusao < 100).length,
  };
}

// ---------- Matriz Impacto × Esforço ----------
export type Quadrante = 'Rápido Ganho' | 'Alta Prioridade' | 'Baixa Prioridade' | 'On Hold';

export const EXPLICACAO_QUADRANTE: Record<Quadrante, string> = {
  'Rápido Ganho': 'Muito resultado com pouco esforço: faça primeiro.',
  'Alta Prioridade': 'Muito resultado, mas exige esforço: planeje bem e execute.',
  'Baixa Prioridade': 'Pouco esforço e pouco resultado: faça se sobrar tempo.',
  'On Hold': 'Muito esforço para pouco resultado: deixe em espera.',
};

export function quadrante(impacto: NivelAB, esforco: NivelAB): Quadrante {
  if (impacto === 'Alto') return esforco === 'Baixo' ? 'Rápido Ganho' : 'Alta Prioridade';
  return esforco === 'Baixo' ? 'Baixa Prioridade' : 'On Hold';
}

export const CRITERIOS_IMPACTO = ['estrategia', 'cliente', 'financeiro', 'risco'] as const;
export const CRITERIOS_ESFORCO = ['custo', 'prazo', 'pessoas', 'complexidade'] as const;
export const PESOS_PADRAO: PesosMatriz = {
  estrategia: 1, cliente: 1, financeiro: 1, risco: 1, custo: 1, prazo: 1, pessoas: 1, complexidade: 1,
};

export function mediaPonderada(notas: NotasMatriz, pesos: PesosMatriz, criterios: readonly (keyof NotasMatriz)[]): number {
  let soma = 0, somaPesos = 0;
  for (const c of criterios) { soma += notas[c] * pesos[c]; somaPesos += pesos[c]; }
  return somaPesos ? soma / somaPesos : 0;
}

/** Modo nota (Profissional): médias ponderadas de 1–5; "Alto" quando ≥ 3. */
export function quadrantePorNotas(notas: NotasMatriz, pesos: PesosMatriz = PESOS_PADRAO) {
  const impacto = mediaPonderada(notas, pesos, CRITERIOS_IMPACTO);
  const esforco = mediaPonderada(notas, pesos, CRITERIOS_ESFORCO);
  const nivelI: NivelAB = impacto >= 3 ? 'Alto' : 'Baixo';
  const nivelE: NivelAB = esforco >= 3 ? 'Alto' : 'Baixo';
  return { impacto, esforco, nivelImpacto: nivelI, nivelEsforco: nivelE, quadrante: quadrante(nivelI, nivelE) };
}

// ---------- KPIs ----------
export type Farol = 'verde' | 'amarelo' | 'vermelho' | 'cinza';
type LancCalc = Pick<KpiLancamento, 'numerador' | 'denominador' | 'resultado_direto'>;

const vazio = (n: number | null | undefined): n is null | undefined => n === null || n === undefined || Number.isNaN(n);

/**
 * numerador ÷ denominador (vazio se denominador 0/vazio), ou resultado_direto quando houver.
 * Em KPIs de unidade '%', a divisão é multiplicada por 100 (meta 5 = 5%).
 */
export function resultadoKpi(l: LancCalc, unidade?: Unidade): number | null {
  if (!vazio(l.resultado_direto)) return l.resultado_direto;
  if (vazio(l.numerador) || vazio(l.denominador) || l.denominador === 0) return null;
  const r = l.numerador / l.denominador;
  return unidade === '%' ? r * 100 : r;
}

export function farolValor(
  resultado: number | null, meta: number | null,
  kpi: Pick<Kpi, 'referencia' | 'tolerancia_amarelo'>,
): Farol {
  if (vazio(resultado) || vazio(meta)) return 'cinza';
  const bom = kpi.referencia === 'Maior Melhor' ? resultado >= meta : resultado <= meta;
  if (bom) return 'verde';
  const tolerancia = Math.abs(meta) * (kpi.tolerancia_amarelo / 100);
  return Math.abs(resultado - meta) <= tolerancia ? 'amarelo' : 'vermelho';
}

/** Último mês com resultado lançado (ordenado por ano/mês). */
export function ultimoLancamento<T extends LancCalc & Pick<KpiLancamento, 'ano' | 'mes'>>(lancs: T[]): T | null {
  const comResultado = lancs.filter((l) => resultadoKpi(l) !== null);
  if (!comResultado.length) return null;
  return comResultado.reduce((m, l) => (l.ano * 12 + l.mes > m.ano * 12 + m.mes ? l : m));
}

/** Farol do KPI: usa o último mês lançado; cinza sem lançamento. */
export function farolKpi(kpi: Pick<Kpi, 'referencia' | 'tolerancia_amarelo' | 'unidade'>, lancs: KpiLancamento[]): Farol {
  const u = ultimoLancamento(lancs);
  return u ? farolValor(resultadoKpi(u, kpi.unidade), u.meta, kpi) : 'cinza';
}

const GRAVIDADE: Record<Farol, number> = { cinza: 0, verde: 1, amarelo: 2, vermelho: 3 };
/** Farol do objetivo = pior farol entre os KPIs ligados (cinza se não houver KPI com farol). */
export function farolObjetivo(farois: Farol[]): Farol {
  return farois.reduce<Farol>((pior, f) => (GRAVIDADE[f] > GRAVIDADE[pior] ? f : pior), 'cinza');
}

export function media(nums: (number | null)[]): number | null {
  const v = nums.filter((n): n is number => !vazio(n));
  return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null;
}
export function mediana(nums: (number | null)[]): number | null {
  const v = nums.filter((n): n is number => !vazio(n)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Situação sugerida pela análise crítica a partir do farol. */
export function situacaoSugerida(f: Farol): 'Dentro do Esperado' | 'Fora do Esperado' | null {
  if (f === 'cinza') return null;
  return f === 'verde' ? 'Dentro do Esperado' : 'Fora do Esperado';
}

// ---------- Finanças pessoais ----------
export function resumoFinancasMes(lancs: Pick<FinLancamento, 'tipo' | 'valor' | 'data'>[], ano: number, mes: number) {
  const prefixo = `${ano}-${String(mes).padStart(2, '0')}`;
  const doMes = lancs.filter((l) => l.data.startsWith(prefixo));
  const receitas = doMes.filter((l) => l.tipo === 'receita').reduce((s, l) => s + Number(l.valor), 0);
  const despesas = doMes.filter((l) => l.tipo === 'despesa').reduce((s, l) => s + Number(l.valor), 0);
  return { receitas, despesas, saldo: receitas - despesas };
}

// ---------- Carreira ----------
/** As N competências com maior lacuna (desejado − atual). */
export function maioresLacunas<T extends { nivel_atual: number; nivel_desejado: number }>(cs: T[], n = 3): T[] {
  return [...cs]
    .filter((c) => c.nivel_desejado > c.nivel_atual)
    .sort((a, b) => (b.nivel_desejado - b.nivel_atual) - (a.nivel_desejado - a.nivel_atual))
    .slice(0, n);
}

/** Iniciativa ativa (conta no limite do plano): não cancelada e ainda abaixo de 100%. */
export function iniciativaAtiva(ini: Pick<Iniciativa, 'status_manual'>, acoes: AcaoCalc[]): boolean {
  return ini.status_manual !== 'cancelado' && pctConclusao(acoes) < 100;
}
