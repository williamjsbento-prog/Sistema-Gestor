/**
 * Estúdio Kaizen: formato dos dados de cada ferramenta (coluna `ferramentas.dados`) e regras puras.
 * Estes formatos são também o "contrato" da futura geração por IA: a IA devolve um JSON
 * nestes moldes e o editor abre pronto (ver docs/IA-estudio-kaizen.md).
 */

export type TipoFerramenta = 'canvas_dor' | 'ishikawa' | 'cinco_porques' | 'processo' | 'quadro' | 'reuniao';

export const FERRAMENTAS: Record<TipoFerramenta, { nome: string; resumo: string; quando: string }> = {
  canvas_dor: {
    nome: 'Canvas da dor', resumo: 'Um quadro para entender a dor da empresa: quem sente, onde, quanto custa e o que já foi tentado.',
    quando: 'No começo: antes de procurar causas, deixe claro qual é o problema e o tamanho dele.',
  },
  ishikawa: {
    nome: 'Diagrama de Ishikawa', resumo: 'Espinha de peixe: organiza as causas de um problema em 6 grupos (6M).',
    quando: 'Quando há muitas causas possíveis e é preciso enxergar todas antes de agir.',
  },
  cinco_porques: {
    nome: '5 Porquês', resumo: 'Pergunta "por quê?" em sequência até chegar à causa raiz.',
    quando: 'Quando o problema é específico e a causa parece estar numa cadeia de motivos.',
  },
  processo: {
    nome: 'Mapeamento de processos', resumo: 'Desenhe o fluxo com raias, tarefas, decisões e eventos.',
    quando: 'Para documentar como o trabalho acontece hoje (AS-IS) e desenhar o ideal (TO-BE).',
  },
  quadro: {
    nome: 'Quadro livre', resumo: 'Quadro branco infinito: notas adesivas, formas, textos e setas, como no Miro.',
    quando: 'Brainstorm, mapa de ideias, jornada do cliente, retrospectiva: tudo que não cabe num formulário.',
  },
  reuniao: {
    nome: 'Reunião e ata', resumo: 'Grave a reunião, gere a ata pronta e transforme o que foi combinado em plano de ação.',
    quando: 'Em reuniões de análise e acompanhamento: ninguém precisa anotar, e cada ação é validada antes de virar tarefa.',
  },
};

/** Ordem e agrupamento das ferramentas na tela inicial do Estúdio. */
export const GRUPOS_FERRAMENTAS: { titulo: string; tipos: TipoFerramenta[] }[] = [
  { titulo: 'Entender a dor', tipos: ['canvas_dor'] },
  { titulo: 'Achar a causa', tipos: ['ishikawa', 'cinco_porques'] },
  { titulo: 'Desenhar', tipos: ['processo', 'quadro'] },
  { titulo: 'Combinar e agir', tipos: ['reuniao'] },
];

export const novoId = () => Math.random().toString(36).slice(2, 10);

// ---------- Ishikawa ----------
export interface CausaIshikawa { id: string; texto: string; raiz?: boolean }
export interface CategoriaIshikawa { id: string; nome: string; causas: CausaIshikawa[] }
export interface DadosIshikawa { efeito: string; categorias: CategoriaIshikawa[] }

export const CATEGORIAS_6M = ['Método', 'Máquina', 'Mão de obra', 'Material', 'Medida', 'Meio ambiente'];
export const ishikawaVazio = (efeito = ''): DadosIshikawa => ({
  efeito, categorias: CATEGORIAS_6M.map((nome) => ({ id: novoId(), nome, causas: [] })),
});
export const causasRaiz = (d: DadosIshikawa) =>
  d.categorias.flatMap((c) => c.causas.filter((x) => x.raiz && x.texto.trim()).map((x) => ({ ...x, categoria: c.nome })));

// ---------- 5 Porquês ----------
export interface DadosCincoPorques { problema: string; porques: { id: string; resposta: string }[]; causaRaiz: string; contramedida: string }
export const cincoPorquesVazio = (problema = ''): DadosCincoPorques => ({
  problema, porques: Array.from({ length: 5 }, () => ({ id: novoId(), resposta: '' })), causaRaiz: '', contramedida: '',
});
/** A causa raiz sugerida é a última resposta preenchida. */
export const causaRaizSugerida = (d: DadosCincoPorques) =>
  [...d.porques].reverse().find((p) => p.resposta.trim())?.resposta.trim() ?? '';

// ---------- Mapeamento de processos (inspirado em BPMN) ----------
export type TipoNo = 'inicio' | 'fim' | 'tarefa' | 'decisao' | 'subprocesso' | 'documento' | 'espera' | 'nota';
export interface NoProcesso {
  id: string; tipo: TipoNo; x: number; y: number; w: number; h: number; texto: string;
  /** Documentação da atividade (como no Bizagi): o que é feito, sistema usado, tempo. */
  doc?: string; responsavel?: string; tempo?: string;
}
export interface LigacaoProcesso { id: string; de: string; para: string; texto?: string }
export interface RaiaProcesso { id: string; nome: string; altura: number }
export interface DadosProcesso { raias: RaiaProcesso[]; nos: NoProcesso[]; ligacoes: LigacaoProcesso[] }

export const TAMANHO_NO: Record<TipoNo, { w: number; h: number }> = {
  inicio: { w: 44, h: 44 }, fim: { w: 44, h: 44 }, espera: { w: 44, h: 44 },
  tarefa: { w: 150, h: 64 }, subprocesso: { w: 150, h: 64 }, documento: { w: 120, h: 70 },
  decisao: { w: 64, h: 64 }, nota: { w: 160, h: 60 },
};
export const ROTULO_NO: Record<TipoNo, string> = {
  inicio: 'Início', fim: 'Fim', tarefa: 'Tarefa', decisao: 'Decisão', subprocesso: 'Subprocesso',
  documento: 'Documento', espera: 'Espera / tempo', nota: 'Anotação',
};
export const LARGURA_ROTULO_RAIA = 36;
export const ALTURA_RAIA = 160;

export const processoVazio = (): DadosProcesso => ({ raias: [{ id: novoId(), nome: 'Raia 1', altura: ALTURA_RAIA }], nos: [], ligacoes: [] });
export const criarNo = (tipo: TipoNo, x: number, y: number, texto = ''): NoProcesso =>
  ({ id: novoId(), tipo, x, y, ...TAMANHO_NO[tipo], texto: texto || (tipo === 'inicio' || tipo === 'fim' ? '' : ROTULO_NO[tipo]) });
export const criarLigacao = (de: string, para: string, texto?: string): LigacaoProcesso => ({ id: novoId(), de, para, texto });

/** Topo (y) de cada raia. */
export function topoRaias(raias: RaiaProcesso[]): number[] {
  const tops: number[] = []; let y = 0;
  for (const r of raias) { tops.push(y); y += r.altura; }
  return tops;
}
/** Em que raia está o centro do nó (índice), ou -1. */
export function raiaDoNo(n: Pick<NoProcesso, 'y' | 'h'>, raias: RaiaProcesso[]): number {
  const cy = n.y + n.h / 2; const tops = topoRaias(raias);
  return tops.findIndex((t, i) => cy >= t && cy < t + raias[i].altura);
}

/**
 * Caminho ortogonal (com cotovelos) entre dois nós: sai pelo lado mais próximo do destino.
 * Devolve os pontos e o meio (para o rótulo "Sim"/"Não").
 */
export function rotaLigacao(a: NoProcesso, b: NoProcesso): { pontos: [number, number][]; meio: [number, number] } {
  const ca = [a.x + a.w / 2, a.y + a.h / 2], cb = [b.x + b.w / 2, b.y + b.h / 2];
  const dx = cb[0] - ca[0], dy = cb[1] - ca[1];
  let pontos: [number, number][];
  if (Math.abs(dx) >= Math.abs(dy)) {
    const s: [number, number] = [dx >= 0 ? a.x + a.w : a.x, ca[1]];
    const e: [number, number] = [dx >= 0 ? b.x : b.x + b.w, cb[1]];
    const mx = Math.round((s[0] + e[0]) / 2);
    pontos = s[1] === e[1] ? [s, e] : [s, [mx, s[1]], [mx, e[1]], e];
  } else {
    const s: [number, number] = [ca[0], dy >= 0 ? a.y + a.h : a.y];
    const e: [number, number] = [cb[0], dy >= 0 ? b.y : b.y + b.h];
    const my = Math.round((s[1] + e[1]) / 2);
    pontos = s[0] === e[0] ? [s, e] : [s, [s[0], my], [e[0], my], e];
  }
  const i = Math.floor((pontos.length - 1) / 2);
  const meio: [number, number] = [(pontos[i][0] + pontos[i + 1][0]) / 2, (pontos[i][1] + pontos[i + 1][1]) / 2];
  return { pontos, meio };
}

/**
 * Monta um processo a partir de etapas em texto (uma por linha). É o mesmo caminho que a
 * geração por IA vai usar: descrição → etapas estruturadas → layout automático.
 *  - "Raia: etapa"   coloca a etapa na raia (cria a raia se precisar)
 *  - "? pergunta"    vira decisão; a próxima etapa é o "Sim"
 *  - "[doc] nome"    vira documento
 */
export function processoDeEtapas(texto: string): DadosProcesso {
  const linhas = texto.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 80);
  const raias: RaiaProcesso[] = [];
  const raiaDe = (nome: string) => {
    let i = raias.findIndex((r) => r.nome.toLowerCase() === nome.toLowerCase());
    if (i < 0) { raias.push({ id: novoId(), nome, altura: ALTURA_RAIA }); i = raias.length - 1; }
    return i;
  };
  const etapas = linhas.map((l) => {
    const m = /^([^:?[\]]{1,40}):\s*(.+)$/.exec(l);
    const raia = m ? raiaDe(m[1].trim()) : -1;
    let t = (m ? m[2] : l).trim();
    let tipo: TipoNo = 'tarefa';
    if (t.startsWith('?')) { tipo = 'decisao'; t = t.slice(1).trim(); }
    else if (/^\[doc\]/i.test(t)) { tipo = 'documento'; t = t.replace(/^\[doc\]\s*/i, ''); }
    return { raia, tipo, texto: t.slice(0, 120) };
  });
  if (!raias.length) raias.push({ id: novoId(), nome: 'Processo', altura: ALTURA_RAIA });
  const tops = topoRaias(raias);
  const noRaia = (i: number) => (i < 0 ? 0 : i);
  const xPasso = 190; let x = LARGURA_ROTULO_RAIA + 40;
  const nos: NoProcesso[] = []; const ligacoes: LigacaoProcesso[] = [];
  const centroY = (r: number, h: number) => tops[r] + raias[r].altura / 2 - h / 2;

  const primeiraRaia = noRaia(etapas[0]?.raia ?? 0);
  const inicio = criarNo('inicio', x, centroY(primeiraRaia, TAMANHO_NO.inicio.h)); nos.push(inicio); x += 100;
  let anterior = inicio; let rotulo: string | undefined;
  for (const e of etapas) {
    const r = e.raia < 0 ? raias.findIndex((_, i) => tops[i] <= anterior.y && anterior.y < tops[i] + raias[i].altura) : e.raia;
    const rr = r < 0 ? 0 : r;
    const n = criarNo(e.tipo, x, centroY(rr, TAMANHO_NO[e.tipo].h), e.texto);
    nos.push(n); ligacoes.push(criarLigacao(anterior.id, n.id, rotulo));
    rotulo = e.tipo === 'decisao' ? 'Sim' : undefined;
    anterior = n; x += xPasso;
  }
  const fim = criarNo('fim', x, centroY(Math.max(0, raiaDoNo(anterior, raias)), TAMANHO_NO.fim.h));
  nos.push(fim); ligacoes.push(criarLigacao(anterior.id, fim.id, rotulo));
  return { raias, nos, ligacoes };
}

/** Problemas comuns de modelagem, para avisar o usuário (não impede salvar). */
export function validarProcesso(d: DadosProcesso): string[] {
  const avisos: string[] = [];
  if (!d.nos.some((n) => n.tipo === 'inicio')) avisos.push('O processo não tem evento de início.');
  if (!d.nos.some((n) => n.tipo === 'fim')) avisos.push('O processo não tem evento de fim.');
  for (const n of d.nos) {
    if (n.tipo === 'nota') continue;
    const sai = d.ligacoes.filter((l) => l.de === n.id).length, entra = d.ligacoes.filter((l) => l.para === n.id).length;
    if (n.tipo !== 'inicio' && !entra) avisos.push(`"${n.texto || ROTULO_NO[n.tipo]}" não recebe nenhuma seta.`);
    if (n.tipo !== 'fim' && !sai) avisos.push(`"${n.texto || ROTULO_NO[n.tipo]}" não leva a lugar nenhum.`);
    if (n.tipo === 'decisao' && sai < 2) avisos.push(`A decisão "${n.texto}" precisa de pelo menos 2 caminhos.`);
  }
  return avisos.slice(0, 8);
}

// ---------- Canvas da dor ----------
export type BlocoCanvas = 'dor' | 'quem' | 'onde' | 'quando' | 'impacto' | 'evidencias' | 'causas' | 'tentativas' | 'sucesso';
export const BLOCOS_CANVAS: { id: BlocoCanvas; titulo: string; pergunta: string }[] = [
  { id: 'dor', titulo: 'A dor', pergunta: 'Qual é o problema, em uma frase que todos entendam?' },
  { id: 'quem', titulo: 'Quem sente', pergunta: 'Clientes, equipes ou parceiros afetados.' },
  { id: 'onde', titulo: 'Onde acontece', pergunta: 'Setor, processo, canal ou unidade.' },
  { id: 'quando', titulo: 'Quando e quanto', pergunta: 'Desde quando, com que frequência, em que momentos.' },
  { id: 'impacto', titulo: 'Impacto', pergunta: 'Quanto custa: dinheiro, tempo, reclamações, KPIs.' },
  { id: 'evidencias', titulo: 'Evidências', pergunta: 'Dados, relatos e fatos que mostram a dor.' },
  { id: 'causas', titulo: 'Causas que suspeitamos', pergunta: 'Hipóteses — confirme depois no Ishikawa ou nos 5 Porquês.' },
  { id: 'tentativas', titulo: 'O que já tentamos', pergunta: 'Ações anteriores e o que aconteceu.' },
  { id: 'sucesso', titulo: 'Como saberemos que resolveu', pergunta: 'Resultado esperado e como medir.' },
];
export interface NotaCanvas { id: string; texto: string; cor: string }
export interface DadosCanvasDor {
  blocos: Record<BlocoCanvas, NotaCanvas[]>;
  /** Matriz GUT, de 1 a 5. */
  gut: { gravidade: number; urgencia: number; tendencia: number };
}
export const CORES_NOTA = ['#FFF3BF', '#D3F9D8', '#D0EBFF', '#FFE3E3', '#E5DBFF', '#FFE8CC'];
export function canvasDorVazio(dor = ''): DadosCanvasDor {
  const blocos = Object.fromEntries(BLOCOS_CANVAS.map((b) => [b.id, [] as NotaCanvas[]])) as unknown as Record<BlocoCanvas, NotaCanvas[]>;
  if (dor.trim()) blocos.dor.push({ id: novoId(), texto: dor.trim(), cor: CORES_NOTA[3] });
  return { blocos, gut: { gravidade: 3, urgencia: 3, tendencia: 3 } };
}
const nivel15 = (v: number) => Math.min(5, Math.max(1, Math.round(Number(v) || 1)));
/** Prioridade GUT (1 a 125) e faixa. */
export function prioridadeGut(g: DadosCanvasDor['gut']) {
  const pontos = nivel15(g.gravidade) * nivel15(g.urgencia) * nivel15(g.tendencia);
  const faixa = pontos >= 64 ? 'Alta' : pontos >= 27 ? 'Média' : 'Baixa';
  return { pontos, faixa } as const;
}
/** Quanto do canvas já foi pensado (blocos com pelo menos uma nota). */
export const preenchimentoCanvas = (d: DadosCanvasDor) =>
  Math.round((BLOCOS_CANVAS.filter((b) => (d.blocos[b.id] ?? []).some((n) => n.texto.trim())).length / BLOCOS_CANVAS.length) * 100);
export const textoDaDor = (d: DadosCanvasDor) => (d.blocos.dor ?? []).map((n) => n.texto.trim()).filter(Boolean).join(' / ');

// ---------- Quadro livre (estilo Miro) ----------
export type TipoItemQuadro = 'nota' | 'texto' | 'retangulo' | 'elipse' | 'losango' | 'moldura';
export interface ItemQuadro { id: string; tipo: TipoItemQuadro; x: number; y: number; w: number; h: number; texto: string; cor: string }
export interface ConectorQuadro { id: string; de: string; para: string; texto?: string }
export interface DadosQuadro { itens: ItemQuadro[]; conectores: ConectorQuadro[] }
export const quadroVazio = (): DadosQuadro => ({ itens: [], conectores: [] });
export const TAMANHO_ITEM: Record<TipoItemQuadro, { w: number; h: number; cor: string }> = {
  nota: { w: 160, h: 140, cor: '#FFF3BF' }, texto: { w: 220, h: 40, cor: 'transparent' },
  retangulo: { w: 180, h: 90, cor: '#D0EBFF' }, elipse: { w: 160, h: 100, cor: '#D3F9D8' },
  losango: { w: 140, h: 120, cor: '#E5DBFF' }, moldura: { w: 520, h: 360, cor: '#F8F9FC' },
};
export const novoItemQuadro = (tipo: TipoItemQuadro, x: number, y: number, texto = ''): ItemQuadro =>
  ({ id: novoId(), tipo, x: Math.round(x), y: Math.round(y), ...TAMANHO_ITEM[tipo], texto: texto || (tipo === 'moldura' ? 'Área' : '') });
/** Itens inteiramente dentro do retângulo de seleção. */
export function itensNaArea(itens: ItemQuadro[], a: { x: number; y: number; w: number; h: number }) {
  const x1 = Math.min(a.x, a.x + a.w), x2 = Math.max(a.x, a.x + a.w), y1 = Math.min(a.y, a.y + a.h), y2 = Math.max(a.y, a.y + a.h);
  return itens.filter((i) => i.x >= x1 && i.y >= y1 && i.x + i.w <= x2 && i.y + i.h <= y2).map((i) => i.id);
}
/** Retângulo que envolve todos os itens (para "ajustar à tela"). */
export function limitesQuadro(itens: ItemQuadro[]) {
  if (!itens.length) return { x: 0, y: 0, w: 800, h: 500 };
  const x = Math.min(...itens.map((i) => i.x)), y = Math.min(...itens.map((i) => i.y));
  return { x, y, w: Math.max(...itens.map((i) => i.x + i.w)) - x, h: Math.max(...itens.map((i) => i.y + i.h)) - y };
}
/** Copia itens (e as setas entre eles), deslocados, com ids novos. */
export function duplicarItens(d: DadosQuadro, ids: string[], dx = 24, dy = 24): { dados: DadosQuadro; novos: string[] } {
  const mapa = new Map<string, string>();
  const copias = d.itens.filter((i) => ids.includes(i.id)).map((i) => { const n = { ...i, id: novoId(), x: i.x + dx, y: i.y + dy }; mapa.set(i.id, n.id); return n; });
  const setas = d.conectores.filter((c) => mapa.has(c.de) && mapa.has(c.para)).map((c) => ({ ...c, id: novoId(), de: mapa.get(c.de)!, para: mapa.get(c.para)! }));
  return { dados: { itens: [...d.itens, ...copias], conectores: [...d.conectores, ...setas] }, novos: copias.map((c) => c.id) };
}
/** Apaga itens e as setas ligadas a eles. */
export const apagarItens = (d: DadosQuadro, ids: string[]): DadosQuadro => ({
  itens: d.itens.filter((i) => !ids.includes(i.id)),
  conectores: d.conectores.filter((c) => !ids.includes(c.id) && !ids.includes(c.de) && !ids.includes(c.para)),
});
