import { describe, expect, it } from 'vitest';
import { compararTextos, leiturasPendentes, listaMestraCsv, publicoDoDocumento, situacaoPrazo } from './documentos';
import type { Documento } from '@/types/db';

const setores = [{ id: 'op', pai_id: null }, { id: 'log', pai_id: 'op' }, { id: 'fin', pai_id: null }];
const pessoas = [
  { id: 'ana', ativo: true, setor_id: 'log' }, { id: 'bia', ativo: true, setor_id: 'fin' },
  { id: 'caio', ativo: false, setor_id: 'op' }, { id: 'davi', ativo: true, setor_id: null },
];
const doc = (p: Partial<Documento>) => ({ id: 'd', status: 'vigente', versao_vigente_id: 'v1', leitura_obrigatoria: true, publico_setores: [], ...p }) as Documento;

describe('documentos: recursos de mercado', () => {
  it('público: vazio é a empresa toda; setor inclui subsetores e ignora inativos', () => {
    expect(publicoDoDocumento(doc({}), pessoas, setores).map((p) => p.id)).toEqual(['ana', 'bia', 'davi']);
    expect(publicoDoDocumento(doc({ publico_setores: ['op'] }), pessoas, setores).map((p) => p.id)).toEqual(['ana']);
  });
  it('leituras pendentes só para quem é do público e não leu a revisão vigente', () => {
    const docs = [doc({ id: 'a', publico_setores: ['op'] }), doc({ id: 'b', leitura_obrigatoria: false }), doc({ id: 'c', versao_vigente_id: 'v9' })];
    const lidas = [{ versao_id: 'v9', usuario_id: 'ana' }];
    expect(leiturasPendentes(pessoas[0], docs, lidas, pessoas, setores).map((d) => d.id)).toEqual(['a']);
    expect(leiturasPendentes(pessoas[1], docs, lidas, pessoas, setores).map((d) => d.id)).toEqual(['c']);
  });
  it('validade: vencida, vence em 60 dias, em dia', () => {
    expect(situacaoPrazo('2026-12-01', '2026-12-30')).toBe('vencida');
    expect(situacaoPrazo('2027-02-10', '2026-12-30')).toBe('vence_logo');
    expect(situacaoPrazo('2027-06-01', '2026-12-30')).toBe('em_dia');
    expect(situacaoPrazo(null, '2026-12-30')).toBe('sem_data');
  });
  it('compara revisões linha a linha', () => {
    expect(compararTextos('a\nb\nc', 'a\nB\nc\nd')).toEqual([
      { tipo: 'igual', texto: 'a' }, { tipo: 'removida', texto: 'b' }, { tipo: 'incluida', texto: 'B' },
      { tipo: 'igual', texto: 'c' }, { tipo: 'incluida', texto: 'd' },
    ]);
  });
  it('lista mestra em CSV protege fórmulas e aspas', () => {
    const csv = listaMestraCsv(['Código', 'Título'], [['POP-001', '=SOMA(1;2)'], ['IT-002', 'Diz "olá"']]);
    expect(csv.startsWith('\uFEFFCódigo;Título\r\n')).toBe(true);
    expect(csv).toContain(`"'=SOMA(1;2)"`);
    expect(csv).toContain('"Diz ""olá"""');
  });
});
