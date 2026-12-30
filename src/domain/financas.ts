/**
 * Finanças (Fase 1): leitura de arquivos CSV/XLSX, plano de contas da S.I., DRE (competência),
 * fluxo de caixa (pagamento), contas a pagar/receber e análise de clientes.
 */
import type { FinanceiroCategoria, FinanceiroLancamento, GrupoFinanceiro } from '@/types/db';

// ---------------------------------------------------------------------
// Plano de contas
// ---------------------------------------------------------------------
export interface InfoGrupo { id: GrupoFinanceiro; nome: string; tipo: 'receita' | 'despesa' | 'ambos'; naDre: boolean }
export const GRUPOS: InfoGrupo[] = [
  { id: 'receita_bruta', nome: 'Receita bruta', tipo: 'receita', naDre: true },
  { id: 'deducoes', nome: 'Deduções e impostos sobre vendas', tipo: 'despesa', naDre: true },
  { id: 'custos', nome: 'Custos dos serviços e produtos', tipo: 'despesa', naDre: true },
  { id: 'pessoal', nome: 'Despesas com pessoal', tipo: 'despesa', naDre: true },
  { id: 'administrativas', nome: 'Despesas administrativas', tipo: 'despesa', naDre: true },
  { id: 'comerciais', nome: 'Despesas comerciais e marketing', tipo: 'despesa', naDre: true },
  { id: 'receitas_financeiras', nome: 'Receitas financeiras', tipo: 'receita', naDre: true },
  { id: 'despesas_financeiras', nome: 'Despesas financeiras', tipo: 'despesa', naDre: true },
  { id: 'outras_receitas', nome: 'Outras receitas', tipo: 'receita', naDre: true },
  { id: 'impostos_lucro', nome: 'IR e CSLL', tipo: 'despesa', naDre: true },
  { id: 'investimentos', nome: 'Investimentos (fora do resultado)', tipo: 'ambos', naDre: false },
  { id: 'emprestimos', nome: 'Empréstimos e financiamentos (fora do resultado)', tipo: 'ambos', naDre: false },
  { id: 'retiradas', nome: 'Retiradas e distribuição aos sócios (fora do resultado)', tipo: 'despesa', naDre: false },
  { id: 'transferencias', nome: 'Transferências entre contas (fora do resultado)', tipo: 'ambos', naDre: false },
];
export const NOME_GRUPO = Object.fromEntries(GRUPOS.map((g) => [g.id, g.nome])) as Record<GrupoFinanceiro, string>;

/** Plano de contas padrão da S.I. (criado na primeira vez; cada empresa ou cliente ajusta o seu). */
export const PLANO_PADRAO: { nome: string; grupo: GrupoFinanceiro }[] = [
  { nome: 'Venda de serviços', grupo: 'receita_bruta' }, { nome: 'Venda de produtos', grupo: 'receita_bruta' },
  { nome: 'Impostos sobre vendas (Simples, ISS, ICMS)', grupo: 'deducoes' }, { nome: 'Taxas de cartão e meios de pagamento', grupo: 'deducoes' },
  { nome: 'Devoluções e descontos', grupo: 'deducoes' },
  { nome: 'Materiais e insumos', grupo: 'custos' }, { nome: 'Mercadorias para revenda', grupo: 'custos' }, { nome: 'Serviços de terceiros (produção)', grupo: 'custos' },
  { nome: 'Salários e encargos', grupo: 'pessoal' }, { nome: 'Benefícios (VT, VR, plano de saúde)', grupo: 'pessoal' }, { nome: 'Pró-labore', grupo: 'pessoal' },
  { nome: 'Aluguel e condomínio', grupo: 'administrativas' }, { nome: 'Água, luz, telefone e internet', grupo: 'administrativas' },
  { nome: 'Contabilidade e honorários', grupo: 'administrativas' }, { nome: 'Sistemas e softwares', grupo: 'administrativas' },
  { nome: 'Manutenção e limpeza', grupo: 'administrativas' }, { nome: 'Material de escritório', grupo: 'administrativas' },
  { nome: 'Marketing e publicidade', grupo: 'comerciais' }, { nome: 'Comissões de vendas', grupo: 'comerciais' },
  { nome: 'Rendimentos de aplicações', grupo: 'receitas_financeiras' },
  { nome: 'Juros, multas e tarifas bancárias', grupo: 'despesas_financeiras' },
  { nome: 'Outras receitas', grupo: 'outras_receitas' }, { nome: 'IRPJ e CSLL', grupo: 'impostos_lucro' },
  { nome: 'Compra de equipamentos', grupo: 'investimentos' }, { nome: 'Empréstimos (entrada e pagamento)', grupo: 'emprestimos' },
  { nome: 'Distribuição de lucros', grupo: 'retiradas' }, { nome: 'Transferência entre contas', grupo: 'transferencias' },
];

// ---------------------------------------------------------------------
// Leitura de valores brasileiros
// ---------------------------------------------------------------------
export const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** "R$ 1.234,56", "-1234.56", "(1.234,56)", 1234.56 → número (negativo quando for o caso). */
export function numeroBr(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v == null) return null;
  let s = String(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/r\$|\s/gi, '');
  if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
  if (/^[DC]$/i.test(s.slice(-1)) && /\d/.test(s)) { if (/D$/i.test(s)) neg = true; s = s.slice(0, -1); }
  if (!/^[\d.,]+$/.test(s)) return null;
  const virgula = s.lastIndexOf(','), ponto = s.lastIndexOf('.');
  if (virgula > ponto) s = s.replace(/\./g, '').replace(',', '.');
  else if (ponto > virgula && virgula >= 0) s = s.replace(/,/g, '');
  else if (ponto >= 0 && virgula < 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.234.567 sem centavos
  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

const iso = (a: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || a < 1990 || a > 2100) return null;
  return dt.toISOString().slice(0, 10);
};
/** dd/mm/aaaa, dd/mm/aa, aaaa-mm-dd, data do Excel (número de série) ou Date → "aaaa-mm-dd". */
export function dataBr(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : iso(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return null; // série do Excel: 1954 a 2119
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s.*)?$/);
  if (m) { const a = Number(m[3]); return iso(a < 100 ? 2000 + a : a, Number(m[2]), Number(m[1])); }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[/.-](\d{4})$/); // mm/aaaa (competência)
  if (m) return iso(Number(m[2]), Number(m[1]), 1);
  return null;
}

// ---------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------
/** Lê CSV com aspas; descobre o separador (; , ou tab) pela primeira linha. */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, '');
  const primeira = t.slice(0, t.indexOf('\n') >= 0 ? t.indexOf('\n') : t.length);
  const conta = (c: string) => primeira.split(c).length - 1;
  const sep = [';', '\t', ','].sort((a, b) => conta(b) - conta(a))[0];
  const linhas: string[][] = []; let linha: string[] = []; let campo = ''; let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c;
    } else if (c === '"' && campo === '') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.some((x) => x.trim())) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo);
  if (linha.some((x) => x.trim())) linhas.push(linha);
  return linhas;
}

/** A linha de cabeçalho é a primeira com 3 ou mais textos (pula títulos de relatório). */
export function linhaCabecalho(linhas: unknown[][]): number {
  const i = linhas.slice(0, 30).findIndex((l) => l.filter((c) => typeof c === 'string' && c.trim() && numeroBr(c) === null && !dataBr(c)).length >= 3);
  return Math.max(0, i);
}
export const assinatura = (cab: unknown[]) => cab.map((c) => semAcento(String(c ?? ''))).join('|').slice(0, 2000);

// ---------------------------------------------------------------------
// Mapeamento de colunas
// ---------------------------------------------------------------------
export type CampoArquivo = 'descricao' | 'valor' | 'saida' | 'tipo' | 'competencia' | 'vencimento' | 'pagamento' | 'status' | 'categoria' | 'pessoa' | 'documento';
export const CAMPOS: { id: CampoArquivo; nome: string; obrigatorio?: boolean; ajuda: string; sinonimos: string[] }[] = [
  { id: 'descricao', nome: 'Descrição', obrigatorio: true, ajuda: 'Histórico ou descrição do lançamento.', sinonimos: ['descricao', 'historico', 'description', 'ds lancamento', 'lancamento', 'procedimento', 'servico', 'produto', 'observacao'] },
  { id: 'valor', nome: 'Valor', obrigatorio: true, ajuda: 'Valor do lançamento (ou a coluna de entradas, se houver entrada e saída separadas).', sinonimos: ['valor', 'valor total', 'valor liquido', 'amount', 'vl_lancamento', 'valor liquido', 'valor (r$)', 'entrada', 'entradas', 'credito'] },
  { id: 'saida', nome: 'Saída (coluna separada)', ajuda: 'Só se o arquivo tem uma coluna para entradas e outra para saídas.', sinonimos: ['saida', 'saidas', 'debito', 'valor saida'] },
  { id: 'tipo', nome: 'Tipo (receita/despesa)', ajuda: 'Coluna que diz se é receita/entrada ou despesa/saída.', sinonimos: ['tipo', 'natureza', 'operacao', 'movimento', 'tipo lancamento', 'e/s', 'd/c'] },
  { id: 'competencia', nome: 'Competência', ajuda: 'Mês a que o lançamento pertence (base da DRE).', sinonimos: ['competencia', 'data competencia', 'mes referencia', 'referencia', 'data atendimento', 'data emissao', 'emissao', 'data'] },
  { id: 'vencimento', nome: 'Vencimento', ajuda: 'Data de vencimento (contas a pagar/receber).', sinonimos: ['vencimento', 'data vencimento', 'data_vencimento', 'due_date', 'dt_vencimento', 'vence em'] },
  { id: 'pagamento', nome: 'Pagamento / recebimento', ajuda: 'Data em que o dinheiro entrou ou saiu (base do fluxo de caixa).', sinonimos: ['pagamento', 'data pagamento', 'data_pagamento', 'data recebimento', 'recebimento', 'baixa', 'data baixa', 'liquidacao', 'data liquidacao', 'pago em', 'paid_at'] },
  { id: 'status', nome: 'Situação', ajuda: 'Pago, em aberto, cancelado…', sinonimos: ['status', 'situacao', 'st_pagamento', 'pago?', 'quitado'] },
  { id: 'categoria', nome: 'Categoria', ajuda: 'Categoria ou plano de contas do sistema do cliente.', sinonimos: ['categoria', 'plano de contas', 'conta', 'classificacao', 'centro de custo', 'grupo', 'category'] },
  { id: 'pessoa', nome: 'Cliente / fornecedor', ajuda: 'Nome do cliente ou fornecedor.', sinonimos: ['cliente', 'fornecedor', 'favorecido', 'pessoa', 'nome', 'sacado', 'cliente/fornecedor', 'contato', 'convenio'] },
  { id: 'documento', nome: 'Nº documento / ID', ajuda: 'Identificador do lançamento no sistema de origem: evita duplicar na próxima importação.', sinonimos: ['documento', 'id', 'codigo', 'n documento', 'numero', 'nf', 'nota fiscal', 'id externo', 'id lancamento', 'id atendimento'] },
];
export type MapaColunas = Partial<Record<CampoArquivo, number>> & { tipoFixo?: 'coluna' | 'sinal' | 'receita' | 'despesa'; guardarNome?: boolean };

/** Sugere a coluna de cada campo pelos nomes do cabeçalho (cada coluna serve a um campo só). */
export function adivinharMapa(cab: unknown[]): MapaColunas {
  // Coluna com dado de paciente nunca é sugerida (LGPD: não importamos nada clínico nem nome de paciente).
  const nomes = cab.map((c) => { const n = semAcento(String(c ?? '')).replace(/_/g, ' '); return n.includes('paciente') ? '' : n; });
  const usados = new Set<number>(); const mapa: MapaColunas = {};
  for (const exato of [true, false]) {
    for (const campo of CAMPOS) {
      if (mapa[campo.id] !== undefined) continue;
      const i = nomes.findIndex((n, idx) => !usados.has(idx) && n && campo.sinonimos.some((s) => (exato ? n === s : n.includes(s))));
      if (i >= 0) { mapa[campo.id] = i; usados.add(i); }
    }
  }
  mapa.tipoFixo = mapa.tipo !== undefined ? 'coluna' : mapa.saida !== undefined ? 'sinal' : 'sinal';
  return mapa;
}

// ---------------------------------------------------------------------
// Conversão das linhas
// ---------------------------------------------------------------------
export interface LinhaImportada {
  tipo: 'receita' | 'despesa'; descricao: string; valor: number; competencia: string | null; vencimento: string | null; pagamento: string | null;
  status: 'aberto' | 'pago' | 'cancelado'; categoria_origem: string | null; pessoa: string | null; documento: string | null; chave: string;
}
/** Impressão digital estável (FNV-1a) para a chave contra duplicidade e para o código anônimo. */
export function impressao(s: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).toUpperCase();
}
export const codigoAnonimo = (nome: string) => `Cliente ${impressao(semAcento(nome)).slice(0, 6)}`;

function lerTipo(v: unknown): 'receita' | 'despesa' | null {
  const s = semAcento(String(v ?? ''));
  if (!s) return null;
  if (/^(r|c|e|\+)$|receita|entrada|credito|recebimento|a receber/.test(s)) return 'receita';
  if (/^(d|s|-)$|despesa|saida|debito|pagamento|a pagar/.test(s)) return 'despesa';
  return null;
}
function lerStatus(v: unknown): 'aberto' | 'pago' | 'cancelado' | null {
  const s = semAcento(String(v ?? ''));
  if (!s) return null;
  if (/cancel|estorn|exclu/.test(s)) return 'cancelado';
  if (/^(sim|s|x|ok)$|pag|quit|liquid|receb|baix|conciliad|realizad/.test(s) && !/a pagar|a receber|nao|pendente|aberto/.test(s)) return 'pago';
  return 'aberto';
}
const texto = (v: unknown, max: number) => { const s = v == null ? '' : v instanceof Date ? '' : String(v).trim(); return s ? s.slice(0, max) : null; };

/** Converte as linhas do arquivo no modelo financeiro único. Linhas sem descrição, valor ou data viram erro. */
export function converterLinhas(linhas: unknown[][], cabecalho: number, mapa: MapaColunas) {
  const validas: LinhaImportada[] = []; const erros: { linha: number; motivo: string }[] = [];
  const vistos = new Map<string, number>();
  const col = (l: unknown[], c?: number) => (c === undefined ? undefined : l[c]);
  linhas.slice(cabecalho + 1).forEach((l, i) => {
    const n = cabecalho + i + 2; // número da linha como no Excel
    if (!l.some((c) => c != null && String(c).trim())) return;
    const desc = texto(col(l, mapa.descricao), 300);
    let valor = numeroBr(col(l, mapa.valor));
    const saida = numeroBr(col(l, mapa.saida));
    let tipo: 'receita' | 'despesa' | null = null;
    if (mapa.saida !== undefined && saida && (!valor || valor === 0)) { valor = -Math.abs(saida); }
    if (mapa.tipoFixo === 'receita' || mapa.tipoFixo === 'despesa') tipo = mapa.tipoFixo;
    else if (mapa.tipoFixo === 'coluna') tipo = lerTipo(col(l, mapa.tipo)) ?? (valor != null && valor < 0 ? 'despesa' : null);
    else if (valor != null) tipo = valor < 0 ? 'despesa' : 'receita';
    const competencia = dataBr(col(l, mapa.competencia));
    const vencimento = dataBr(col(l, mapa.vencimento));
    const pagamento = dataBr(col(l, mapa.pagamento));
    let status = mapa.status !== undefined ? lerStatus(col(l, mapa.status)) : null;
    if (!status) status = pagamento ? 'pago' : 'aberto';
    if (status === 'pago' && !pagamento && mapa.status !== undefined) status = 'aberto';
    if (/^(total|saldo|subtotal)/i.test(desc ?? '')) return; // linhas de total do relatório
    const motivo = !desc ? 'sem descrição' : valor == null ? 'valor inválido' : valor === 0 ? 'valor zero' : !tipo ? 'não deu para saber se é receita ou despesa'
      : !(competencia || vencimento || pagamento) ? 'sem nenhuma data válida' : null;
    if (motivo) { erros.push({ linha: n, motivo }); return; }
    const nomeOrig = texto(col(l, mapa.pessoa), 150);
    const pessoa = nomeOrig ? (mapa.guardarNome ? nomeOrig : codigoAnonimo(nomeOrig)) : null;
    const documento = texto(col(l, mapa.documento), 80);
    const base = documento ? `id:${tipo}:${documento}` : `h:${impressao([tipo, competencia, vencimento, pagamento, Math.abs(valor!).toFixed(2), semAcento(desc!), semAcento(nomeOrig ?? '')].join('|'))}`;
    const rep = (vistos.get(base) ?? 0) + 1; vistos.set(base, rep);
    validas.push({
      tipo: tipo!, descricao: desc!, valor: Math.round(Math.abs(valor!) * 100) / 100, competencia, vencimento, pagamento, status,
      categoria_origem: texto(col(l, mapa.categoria), 120), pessoa, documento, chave: rep > 1 ? `${base}#${rep}` : base,
    });
  });
  return { validas, erros };
}

// ---------------------------------------------------------------------
// Cálculos
// ---------------------------------------------------------------------
type L = Pick<FinanceiroLancamento, 'tipo' | 'valor' | 'competencia' | 'vencimento' | 'pagamento' | 'status' | 'categoria_id'> & Partial<Pick<FinanceiroLancamento, 'pessoa' | 'descricao' | 'id'>>;
/** Data da DRE: competência; se faltar, vencimento; depois pagamento. */
export const dataDre = (l: L) => l.competencia ?? l.vencimento ?? l.pagamento;
const mesDe = (d: string | null | undefined) => (d ? Number(d.slice(5, 7)) : 0);
const anoDe = (d: string | null | undefined) => (d ? Number(d.slice(0, 4)) : 0);
const r2 = (n: number) => Math.round(n * 100) / 100;

export interface LinhaDre { id: string; nome: string; valores: number[]; total: number; tipo: 'grupo' | 'subtotal' | 'resultado' | 'info'; pct?: number[] }
/** DRE gerencial do ano, por competência. valores[0..11] = meses; cancelados ficam fora. */
export function calcularDre(lancs: L[], cats: Pick<FinanceiroCategoria, 'id' | 'grupo'>[], ano: number) {
  const grupoDe = new Map(cats.map((c) => [c.id, c.grupo]));
  const soma: Record<string, number[]> = {};
  const add = (k: string, m: number, v: number) => { (soma[k] ??= Array(12).fill(0))[m - 1] += v; };
  for (const l of lancs) {
    const d = dataDre(l);
    if (l.status === 'cancelado' || anoDe(d) !== ano) continue;
    const g = l.categoria_id ? grupoDe.get(l.categoria_id) : undefined;
    const sinal = l.tipo === 'receita' ? 1 : -1;
    add(g ?? (l.tipo === 'receita' ? 'sem_cat_receita' : 'sem_cat_despesa'), mesDe(d), sinal * Number(l.valor));
  }
  const v = (k: string) => soma[k] ?? Array(12).fill(0);
  const mais = (...ks: string[]) => Array.from({ length: 12 }, (_, i) => ks.reduce((s, k) => s + v(k)[i], 0));
  const linha = (id: string, nome: string, valores: number[], tipo: LinhaDre['tipo']): LinhaDre =>
    ({ id, nome, valores: valores.map(r2), total: r2(valores.reduce((s, x) => s + x, 0)), tipo });
  const receitaBruta = mais('receita_bruta', 'sem_cat_receita');
  const liquida = mais('receita_bruta', 'sem_cat_receita', 'deducoes');
  const bruto = mais('receita_bruta', 'sem_cat_receita', 'deducoes', 'custos');
  const operacional = mais('receita_bruta', 'sem_cat_receita', 'deducoes', 'custos', 'pessoal', 'administrativas', 'comerciais', 'sem_cat_despesa');
  const antesIr = mais('receita_bruta', 'sem_cat_receita', 'deducoes', 'custos', 'pessoal', 'administrativas', 'comerciais', 'sem_cat_despesa', 'receitas_financeiras', 'despesas_financeiras', 'outras_receitas');
  const liquido = mais('receita_bruta', 'sem_cat_receita', 'deducoes', 'custos', 'pessoal', 'administrativas', 'comerciais', 'sem_cat_despesa', 'receitas_financeiras', 'despesas_financeiras', 'outras_receitas', 'impostos_lucro');
  const pct = (x: number[]) => x.map((n, i) => (receitaBruta[i] ? Math.round((n / receitaBruta[i]) * 1000) / 10 : 0));
  const linhas: LinhaDre[] = [
    linha('receita_bruta', 'Receita bruta', v('receita_bruta'), 'grupo'),
    ...(soma.sem_cat_receita ? [linha('sem_cat_receita', 'Receitas sem categoria', v('sem_cat_receita'), 'grupo')] : []),
    linha('deducoes', '(−) Deduções e impostos sobre vendas', v('deducoes'), 'grupo'),
    linha('receita_liquida', '= Receita líquida', liquida, 'subtotal'),
    linha('custos', '(−) Custos dos serviços e produtos', v('custos'), 'grupo'),
    { ...linha('lucro_bruto', '= Lucro bruto', bruto, 'subtotal'), pct: pct(bruto) },
    linha('pessoal', '(−) Despesas com pessoal', v('pessoal'), 'grupo'),
    linha('administrativas', '(−) Despesas administrativas', v('administrativas'), 'grupo'),
    linha('comerciais', '(−) Despesas comerciais e marketing', v('comerciais'), 'grupo'),
    ...(soma.sem_cat_despesa ? [linha('sem_cat_despesa', '(−) Despesas sem categoria', v('sem_cat_despesa'), 'grupo')] : []),
    { ...linha('operacional', '= Resultado operacional', operacional, 'subtotal'), pct: pct(operacional) },
    linha('financeiro', '(±) Resultado financeiro e outras receitas', mais('receitas_financeiras', 'despesas_financeiras', 'outras_receitas'), 'grupo'),
    linha('antes_ir', '= Resultado antes do IR', antesIr, 'subtotal'),
    linha('impostos_lucro', '(−) IR e CSLL', v('impostos_lucro'), 'grupo'),
    { ...linha('liquido', '= Lucro líquido', liquido, 'resultado'), pct: pct(liquido) },
    linha('investimentos', 'Investimentos', v('investimentos'), 'info'),
    linha('emprestimos', 'Empréstimos e financiamentos', v('emprestimos'), 'info'),
    linha('retiradas', 'Retiradas e distribuição aos sócios', v('retiradas'), 'info'),
  ];
  const margem = (k: string) => { const l = linhas.find((x) => x.id === k)!; const rb = receitaBruta.reduce((s, x) => s + x, 0); return rb ? Math.round((l.total / rb) * 1000) / 10 : null; };
  return { linhas, receitaBruta: r2(receitaBruta.reduce((s, x) => s + x, 0)), lucroLiquido: linhas.find((x) => x.id === 'liquido')!.total, margemLiquida: margem('liquido'), margemBruta: margem('lucro_bruto') };
}

/** Fluxo de caixa do ano: realizado (pago, pela data de pagamento) e previsto (em aberto, pelo vencimento). */
export function calcularFluxo(lancs: L[], ano: number) {
  const meses = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, entradas: 0, saidas: 0, aReceber: 0, aPagar: 0, saldo: 0, acumulado: 0 }));
  for (const l of lancs) {
    if (l.status === 'cancelado') continue;
    const d = l.status === 'pago' ? l.pagamento : l.vencimento ?? l.competencia;
    if (anoDe(d) !== ano) continue;
    const m = meses[mesDe(d) - 1]; const v = Number(l.valor);
    if (l.status === 'pago') { if (l.tipo === 'receita') m.entradas += v; else m.saidas += v; }
    else if (l.tipo === 'receita') m.aReceber += v; else m.aPagar += v;
  }
  let acc = 0;
  for (const m of meses) {
    m.entradas = r2(m.entradas); m.saidas = r2(m.saidas); m.aReceber = r2(m.aReceber); m.aPagar = r2(m.aPagar);
    m.saldo = r2(m.entradas - m.saidas); acc += m.saldo + m.aReceber - m.aPagar; m.acumulado = r2(acc);
  }
  return meses;
}

export type Faixa = 'vencido' | 'hoje' | 'sete' | 'trinta' | 'depois' | 'sem_data';
export const NOME_FAIXA: Record<Faixa, string> = { vencido: 'Vencidas', hoje: 'Vencem hoje', sete: 'Próximos 7 dias', trinta: 'Próximos 30 dias', depois: 'Depois de 30 dias', sem_data: 'Sem vencimento' };
/** Em que faixa de vencimento está uma conta em aberto. */
export function faixaVencimento(venc: string | null, hoje: string): Faixa {
  if (!venc) return 'sem_data';
  if (venc < hoje) return 'vencido';
  if (venc === hoje) return 'hoje';
  const dias = (Date.parse(venc) - Date.parse(hoje)) / 86400000;
  return dias <= 7 ? 'sete' : dias <= 30 ? 'trinta' : 'depois';
}

/** Clientes (quem gerou receita): faturamento, ticket médio, em aberto, vencido e curva ABC. */
export function analisarClientes(lancs: L[], hoje: string, ano?: number) {
  const mapa = new Map<string, { pessoa: string; total: number; qtd: number; ultima: string | null; aberto: number; vencido: number }>();
  for (const l of lancs) {
    if (l.tipo !== 'receita' || l.status === 'cancelado') continue;
    const d = dataDre(l);
    if (ano && anoDe(d) !== ano) continue;
    const k = l.pessoa?.trim() || 'Sem cliente informado';
    const c = mapa.get(k) ?? { pessoa: k, total: 0, qtd: 0, ultima: null, aberto: 0, vencido: 0 };
    c.total += Number(l.valor); c.qtd++;
    if (d && (!c.ultima || d > c.ultima)) c.ultima = d;
    if (l.status === 'aberto') { c.aberto += Number(l.valor); if (l.vencimento && l.vencimento < hoje) c.vencido += Number(l.valor); }
    mapa.set(k, c);
  }
  const lista = [...mapa.values()].sort((a, b) => b.total - a.total);
  const total = lista.reduce((s, c) => s + c.total, 0);
  let acc = 0;
  const clientes = lista.map((c) => {
    const antes = acc; acc += c.total;
    const classe: 'A' | 'B' | 'C' = total && antes / total < 0.8 ? 'A' : total && antes / total < 0.95 ? 'B' : 'C';
    return { ...c, total: r2(c.total), aberto: r2(c.aberto), vencido: r2(c.vencido), ticket: r2(c.total / c.qtd), participacao: total ? Math.round((c.total / total) * 1000) / 10 : 0, classe };
  });
  const top5 = total ? Math.round((clientes.slice(0, 5).reduce((s, c) => s + c.total, 0) / total) * 1000) / 10 : 0;
  return { clientes, total: r2(total), concentracaoTop5: top5 };
}

/** Anos que têm lançamentos (o mais recente primeiro). */
export const anosComDados = (lancs: L[]) => [...new Set(lancs.map((l) => anoDe(dataDre(l))).filter(Boolean))].sort((a, b) => b - a);
