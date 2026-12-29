/**
 * Reunião e ata (Estúdio Kaizen): formato dos dados, ata em texto e a extração "local"
 * de decisões e ações a partir da transcrição — usada quando a IA não está ligada.
 * Nada vira tarefa sem a validação de uma pessoa (decisao = 'aceita').
 */
import { novoId } from './ferramentas';

export type DecisaoAcao = 'pendente' | 'aceita' | 'descartada';
export interface AcaoSugerida {
  id: string; o_que: string; por_que: string; responsavel_id: string | null;
  /** Nome como foi dito na reunião (quando não achamos a pessoa no cadastro). */
  responsavel_texto: string; prazo: string | null; origem: 'ia' | 'texto' | 'manual'; decisao: DecisaoAcao;
}
export interface AtaReuniao { resumo: string; decisoes: string[]; pontos: string[]; geradaPor: 'ia' | 'local'; geradaEm: string }
export interface DadosReuniao {
  data: string; local: string; pauta: string;
  participantes: string[]; convidados: string;
  duracaoSeg: number; transcricao: string;
  ata: AtaReuniao | null; acoes: AcaoSugerida[];
}
export const reuniaoVazia = (data: string, pauta = ''): DadosReuniao => ({
  data, local: '', pauta, participantes: [], convidados: '', duracaoSeg: 0, transcricao: '', ata: null, acoes: [],
});

const sem = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
export const frases = (texto: string) => texto.replace(/\s+/g, ' ').split(/(?<=[.!?;])\s+|\n+/).map((f) => f.trim()).filter((f) => f.length > 3);

const RE_ACAO = /\b(vamos|vou|vai|vao|precisa(mos)?|ficou de|fica com|fica responsavel|responsavel|encaminhar|providenciar|verificar|levantar|criar|enviar|mandar|ligar|agendar|marcar|revisar|ajustar|treinar|comprar|corrigir|implantar|atualizar|preparar|apresentar|definir)\b/;
const RE_DECISAO = /\b(decidimos|decidido|ficou decidido|definimos|ficou definido|aprovad[oa]s?|acordad[oa]|combinamos|ficou combinado)\b/;
const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

const iso = (d: Date) => d.toISOString().slice(0, 10);
const mais = (hoje: string, dias: number) => { const d = new Date(`${hoje}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + dias); return iso(d); };

/** Prazo falado: "até dia 15", "até 15/01", "amanhã", "até sexta", "semana que vem", "fim do mês". */
export function lerPrazo(frase: string, hoje: string): string | null {
  const f = sem(frase);
  let m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(f);
  if (m) {
    const anoHoje = Number(hoje.slice(0, 4));
    let ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : anoHoje;
    let d = `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (!m[3] && d < hoje) { ano++; d = `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    return Number.isNaN(new Date(d).getTime()) ? null : d;
  }
  m = /\bdia (\d{1,2})\b/.exec(f);
  if (m) {
    const dia = Number(m[1]); if (dia < 1 || dia > 31) return null;
    const [a, me] = [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7))];
    let d = `${a}-${String(me).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    if (d < hoje) { const p = new Date(Date.UTC(a, me, dia, 12)); d = iso(p); }
    return d;
  }
  if (/\bamanha\b/.test(f)) return mais(hoje, 1);
  if (/\bsemana que vem\b|\bproxima semana\b/.test(f)) return mais(hoje, 7);
  if (/\b(fim|final) do mes\b/.test(f)) { const d = new Date(`${hoje}T12:00:00Z`); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 12))); }
  m = /\bem (\d{1,3}) dias\b/.exec(f);
  if (m) return mais(hoje, Number(m[1]));
  const w = DIAS.findIndex((d) => new RegExp(`\\b(ate|na|no|nesta|proxima) (${d})(-feira)?\\b`).test(f));
  if (w >= 0) { const atual = new Date(`${hoje}T12:00:00Z`).getUTCDay(); return mais(hoje, ((w - atual + 7) % 7) || 7); }
  return null;
}

/** Pessoa citada na frase, pelo nome completo ou primeiro nome (sem confundir "Ana" com "banana"). */
export function pessoaCitada(frase: string, pessoas: { id: string; nome: string }[]): { id: string; nome: string } | null {
  const f = ` ${sem(frase).replace(/[^a-z0-9 ]/g, ' ')} `;
  const completo = pessoas.find((p) => f.includes(` ${sem(p.nome)} `));
  if (completo) return completo;
  const porPrimeiro = pessoas.filter((p) => f.includes(` ${sem(p.nome.split(' ')[0])} `));
  return porPrimeiro.length === 1 ? porPrimeiro[0] : null;
}

/** Sem IA: decisões e ações pelo jeito como as pessoas falam ("fica com a Ana até sexta"). */
export function extrairDaTranscricao(texto: string, pessoas: { id: string; nome: string }[], hoje: string) {
  const decisoes: string[] = []; const acoes: AcaoSugerida[] = [];
  for (const fr of frases(texto)) {
    const f = sem(fr);
    if (RE_DECISAO.test(f)) { decisoes.push(fr); continue; }
    if (!RE_ACAO.test(f) || fr.length < 12) continue;
    const p = pessoaCitada(fr, pessoas);
    acoes.push({
      id: novoId(), o_que: fr.replace(/[.;!]+$/, '').slice(0, 500), por_que: '', responsavel_id: p?.id ?? null,
      responsavel_texto: p?.nome ?? '', prazo: lerPrazo(fr, hoje), origem: 'texto', decisao: 'pendente',
    });
  }
  return { decisoes: decisoes.slice(0, 30), acoes: acoes.slice(0, 40) };
}

export const fmtDuracao = (seg: number) => {
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = Math.floor(seg % 60);
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

/** Ata local: um resumo objetivo do que se sabe, mais as decisões encontradas. */
export function ataLocal(d: DadosReuniao, nomes: string[], decisoes: string[]): AtaReuniao {
  const qtd = nomes.length + (d.convidados.trim() ? d.convidados.split(/[,;]/).filter((x) => x.trim()).length : 0);
  const pontos = d.pauta.split(/\n+/).map((x) => x.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
  const resumo = [
    `Reunião${d.duracaoSeg ? ` de ${fmtDuracao(d.duracaoSeg)}` : ''}${qtd ? ` com ${qtd} participante(s)` : ''}.`,
    pontos.length ? `Assuntos: ${pontos.join('; ')}.` : '',
    frases(d.transcricao).length ? `Foram registradas ${frases(d.transcricao).length} falas na transcrição.` : '',
  ].filter(Boolean).join(' ');
  return { resumo, decisoes, pontos, geradaPor: 'local', geradaEm: new Date().toISOString() };
}

/** Ata em texto, pronta para copiar, enviar ou imprimir. */
export function textoAta(titulo: string, d: DadosReuniao, nome: (id: string | null) => string, fmtData: (s: string) => string): string {
  const L: string[] = [`ATA DE REUNIÃO — ${titulo}`, `Data: ${fmtData(d.data)}${d.local ? ` · Local: ${d.local}` : ''}${d.duracaoSeg ? ` · Duração: ${fmtDuracao(d.duracaoSeg)}` : ''}`];
  const part = [...d.participantes.map((p) => nome(p)), ...d.convidados.split(/[,;]/).map((x) => x.trim()).filter(Boolean)];
  if (part.length) L.push(`Participantes: ${part.join(', ')}`);
  if (d.ata?.pontos.length) L.push('', 'PAUTA', ...d.ata.pontos.map((p, i) => `${i + 1}. ${p}`));
  if (d.ata?.resumo) L.push('', 'RESUMO', d.ata.resumo);
  if (d.ata?.decisoes.length) L.push('', 'DECISÕES', ...d.ata.decisoes.map((x) => `• ${x}`));
  const aceitas = d.acoes.filter((a) => a.decisao === 'aceita');
  if (aceitas.length) {
    L.push('', 'AÇÕES COMBINADAS');
    aceitas.forEach((a, i) => L.push(`${i + 1}. ${a.o_que} — ${a.responsavel_id ? nome(a.responsavel_id) : a.responsavel_texto || 'sem responsável'}${a.prazo ? ` — até ${fmtData(a.prazo)}` : ''}`));
  }
  return L.join('\n');
}

/** Troca as sugestões pendentes pelas novas; as já validadas, descartadas e as manuais ficam. */
export function mesclarAcoes(atuais: AcaoSugerida[], novas: AcaoSugerida[]): AcaoSugerida[] {
  const mantidas = atuais.filter((a) => a.decisao !== 'pendente' || a.origem === 'manual');
  const vistas = new Set(mantidas.map((a) => sem(a.o_que)));
  return [...mantidas, ...novas.filter((n) => !vistas.has(sem(n.o_que)))];
}
