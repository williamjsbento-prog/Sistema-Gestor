import { describe, expect, it } from 'vitest';
import { etapaAtual, proximoCodigoDocumento, rotuloRevisao, situacaoRevisao } from './documentos';
import type { DocumentoAprovacao, DocumentoVersao } from '@/types/db';

describe('documentos', () => {
  it('próximo código por tipo', () => {
    expect(proximoCodigoDocumento(['POP-001', 'POP-007', 'IT-020'], 'procedimento')).toBe('POP-008');
    expect(proximoCodigoDocumento([], 'instrucao')).toBe('IT-001');
  });
  it('rótulo da revisão', () => expect(rotuloRevisao(3)).toBe('Rev. 03'));
  it('situação da revisão periódica', () => {
    expect(situacaoRevisao('2026-01-01', '2026-02-01')).toBe('vencida');
    expect(situacaoRevisao('2026-02-20', '2026-02-01')).toBe('vence_logo');
    expect(situacaoRevisao('2026-09-01', '2026-02-01')).toBe('em_dia');
    expect(situacaoRevisao(null, '2026-02-01')).toBe('sem_data');
  });
  it('aprovador só decide depois da revisão', () => {
    const v = { id: 'v', status: 'em_aprovacao', rodada: 1 } as DocumentoVersao;
    const a = (id: string, etapa: 'revisao' | 'aprovacao', decisao: DocumentoAprovacao['decisao'] = 'pendente') =>
      ({ id, versao_id: 'v', rodada: 1, etapa, decisao }) as DocumentoAprovacao;
    const lista = [a('r', 'revisao'), a('p', 'aprovacao')];
    const e = etapaAtual(v, lista);
    expect(e.etapa).toBe('revisao');
    expect(e.daVez(lista[1])).toBe(false);
    expect(etapaAtual(v, [a('r', 'revisao', 'aprovado'), lista[1]]).daVez(lista[1])).toBe(true);
  });
});
