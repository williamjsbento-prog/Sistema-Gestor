/** Gestão de Documentos: rótulos, códigos e situação de revisão. O fluxo de status vive no banco (0008). */
import type { DocumentoAprovacao, DocumentoVersao, StatusDocumento, StatusVersao, TipoDocumento } from '@/types/db';

export const TIPOS_DOCUMENTO: Record<TipoDocumento, { nome: string; prefixo: string }> = {
  procedimento: { nome: 'Procedimento (POP)', prefixo: 'POP' },
  instrucao: { nome: 'Instrução de trabalho', prefixo: 'IT' },
  politica: { nome: 'Política', prefixo: 'POL' },
  manual: { nome: 'Manual', prefixo: 'MAN' },
  formulario: { nome: 'Formulário', prefixo: 'FOR' },
  registro: { nome: 'Registro', prefixo: 'REG' },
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
