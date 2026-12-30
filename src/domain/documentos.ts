/** Gestão de Documentos: rótulos, códigos e situação de revisão. O fluxo de status vive no banco (0008). */
import type { Documento, DocumentoAprovacao, DocumentoVersao, StatusDocumento, StatusVersao, TipoDocumento } from '@/types/db';
import { setorEDescendentes } from './setores';

export const TIPOS_DOCUMENTO: Record<TipoDocumento, { nome: string; prefixo: string }> = {
  procedimento: { nome: 'Procedimento (POP)', prefixo: 'POP' },
  instrucao: { nome: 'Instrução de trabalho', prefixo: 'IT' },
  politica: { nome: 'Política', prefixo: 'POL' },
  manual: { nome: 'Manual', prefixo: 'MAN' },
  formulario: { nome: 'Formulário', prefixo: 'FOR' },
  registro: { nome: 'Registro', prefixo: 'REG' },
  externo: { nome: 'Documento externo (norma, lei)', prefixo: 'EXT' },
  licenca: { nome: 'Licença / alvará', prefixo: 'LIC' },
  outro: { nome: 'Outro', prefixo: 'DOC' },
};

export const STATUS_DOCUMENTO: Record<StatusDocumento, { nome: string; cor: string }> = {
  rascunho: { nome: 'Em elaboração', cor: '#868E96' },
  vigente: { nome: 'Vigente', cor: '#2F9E44' },
  obsoleto: { nome: 'Obsoleto', cor: '#C92A2A' },
};
export const STATUS_VERSAO: Record<StatusVersao, { nome: string; cor: string }> = {
  rascunho: { nome: 'Rascunho', cor: '#868E96' },
  em_aprovacao: { nome: 'Em aprovação', cor: '#E67700' },
  reprovada: { nome: 'Devolvida', cor: '#C92A2A' },
  aprovada: { nome: 'Vigente', cor: '#2F9E44' },
  obsoleta: { nome: 'Obsoleta', cor: '#ADB5BD' },
};

export const RE_CODIGO_DOC = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,29}$/;
export const rotuloRevisao = (n: number) => `Rev. ${String(n).padStart(2, '0')}`;

/** Próximo código livre do tipo: POP-001, POP-002… */
export function proximoCodigoDocumento(codigos: string[], tipo: TipoDocumento): string {
  const p = TIPOS_DOCUMENTO[tipo].prefixo;
  const re = new RegExp(`^${p}-(\\d+)$`, 'i');
  const max = codigos.reduce((m, c) => Math.max(m, Number(re.exec(c)?.[1] ?? 0)), 0);
  return `${p}-${String(max + 1).padStart(3, '0')}`;
}

export type SituacaoRevisao = 'em_dia' | 'vence_logo' | 'vencida' | 'sem_data';
/** Revisão periódica: vencida, vence em até 30 dias, ou em dia. */
export function situacaoRevisao(proxima: string | null, hoje: string): SituacaoRevisao {
  if (!proxima) return 'sem_data';
  if (proxima < hoje) return 'vencida';
  const limite = new Date(hoje + 'T00:00:00'); limite.setDate(limite.getDate() + 30);
  return proxima <= limite.toISOString().slice(0, 10) ? 'vence_logo' : 'em_dia';
}

/** A versão em andamento (rascunho, em aprovação ou devolvida), se houver. */
export const versaoEmAndamento = (versoes: DocumentoVersao[]) =>
  versoes.filter((v) => v.status === 'rascunho' || v.status === 'em_aprovacao' || v.status === 'reprovada').sort((a, b) => b.numero - a.numero)[0];

/** Aprovações da rodada atual de uma versão, e de quem é a vez. */
export function etapaAtual(v: DocumentoVersao, aprovacoes: DocumentoAprovacao[]) {
  const daRodada = aprovacoes.filter((a) => a.versao_id === v.id && a.rodada === v.rodada);
  const revisaoPendente = daRodada.some((a) => a.etapa === 'revisao' && a.decisao === 'pendente');
  const daVez = (a: DocumentoAprovacao) => a.decisao === 'pendente' && v.status === 'em_aprovacao' && (a.etapa === 'revisao' || !revisaoPendente);
  return { daRodada, etapa: revisaoPendente ? 'revisao' as const : 'aprovacao' as const, daVez };
}

// ---------------------------------------------------------------------
// Recursos de mercado: público de leitura, validade, comparação e lista mestra
// ---------------------------------------------------------------------
type Pessoa = { id: string; ativo: boolean; setor_id: string | null };
type SetorArvore = { id: string; pai_id: string | null };

/** Quem deve ler o documento: as pessoas ativas dos setores do público (com subsetores); vazio = toda a empresa. */
export function publicoDoDocumento<P extends Pessoa>(d: Pick<Documento, 'publico_setores'>, pessoas: P[], setores: SetorArvore[]): P[] {
  const ativos = pessoas.filter((p) => p.ativo);
  const alvo = d.publico_setores ?? [];
  if (!alvo.length) return ativos;
  const ids = new Set(alvo.flatMap((s) => setorEDescendentes(setores, s)));
  return ativos.filter((p) => p.setor_id && ids.has(p.setor_id));
}

/** Documentos vigentes de leitura obrigatória que a pessoa ainda não confirmou na revisão vigente. */
export function leiturasPendentes(eu: Pessoa, docs: Documento[], leituras: { versao_id: string; usuario_id: string }[], pessoas: Pessoa[], setores: SetorArvore[]) {
  return docs.filter((d) => d.status === 'vigente' && d.leitura_obrigatoria && d.versao_vigente_id
    && publicoDoDocumento(d, pessoas, setores).some((p) => p.id === eu.id)
    && !leituras.some((l) => l.versao_id === d.versao_vigente_id && l.usuario_id === eu.id));
}

/** Situação de uma data-limite (validade de licença): vencida, vence em até `dias`, em dia ou sem data. */
export function situacaoPrazo(data: string | null | undefined, hoje: string, dias = 60): SituacaoRevisao {
  if (!data) return 'sem_data';
  if (data < hoje) return 'vencida';
  const limite = new Date(hoje + 'T00:00:00'); limite.setDate(limite.getDate() + dias);
  return data <= limite.toISOString().slice(0, 10) ? 'vence_logo' : 'em_dia';
}

export type LinhaDiff = { tipo: 'igual' | 'incluida' | 'removida'; texto: string };

/** Compara duas revisões linha a linha (LCS). Textos muito grandes caem num modo simples para não travar a tela. */
export function compararTextos(antes: string, depois: string): LinhaDiff[] {
  const a = antes.split('\n'); const b = depois.split('\n');
  if (a.length * b.length > 4_000_000) {
    const sa = new Set(a); const sb = new Set(b);
    return [...a.filter((l) => !sb.has(l)).map((texto) => ({ tipo: 'removida' as const, texto })), ...b.map((texto) => ({ tipo: sa.has(texto) ? 'igual' as const : 'incluida' as const, texto }))];
  }
  const m = a.length; const n = b.length;
  const t: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out: LinhaDiff[] = [];
  let i = 0; let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) { out.push({ tipo: 'igual', texto: a[i] }); i++; j++; }
    else if (t[i + 1][j] >= t[i][j + 1]) out.push({ tipo: 'removida', texto: a[i++] });
    else out.push({ tipo: 'incluida', texto: b[j++] });
  }
  while (i < m) out.push({ tipo: 'removida', texto: a[i++] });
  while (j < n) out.push({ tipo: 'incluida', texto: b[j++] });
  return out;
}

const celulaCsv = (v: string) => {
  // Evita que o Excel execute fórmulas vindas do conteúdo (=, +, -, @).
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Lista mestra em CSV (separador ;, com BOM para o Excel abrir acentos certo). */
export function listaMestraCsv(cabecalho: string[], linhas: string[][]) {
  return '\uFEFF' + [cabecalho, ...linhas].map((l) => l.map(celulaCsv).join(';')).join('\r\n');
}
