import { describe, expect, it } from 'vitest';
import { codigoNc, ncVencida, prazoSugerido, resumoNc } from './naoConformidades';
import type { NaoConformidade } from '@/types/db';

const nc = (p: Partial<NaoConformidade>) => ({ status: 'aberta', gravidade: 'media', data_ocorrencia: '2027-01-01', prazo: null,
  custo: null, eficaz: null, encerrada_em: null, ...p }) as NaoConformidade;

describe('não conformidades', () => {
  it('código com ano e número de 3 dígitos', () => expect(codigoNc({ ano: 2027, numero: 7 })).toBe('NC-2027-007'));
  it('prazo sugerido pela gravidade', () => {
    expect(prazoSugerido('alta', '2027-01-30')).toBe('2027-02-06');
    expect(prazoSugerido('baixa', '2027-01-01')).toBe('2027-01-31');
  });
  it('vencida só quando ativa e com prazo passado', () => {
    expect(ncVencida(nc({ prazo: '2027-01-05' }), '2027-01-10')).toBe(true);
    expect(ncVencida(nc({ prazo: '2027-01-05', status: 'encerrada' }), '2027-01-10')).toBe(false);
    expect(ncVencida(nc({}), '2027-01-10')).toBe(false);
  });
  it('resumo: abertas, eficácia e tempo médio', () => {
    const r = resumoNc([
      nc({ gravidade: 'alta', prazo: '2027-01-02' }),
      nc({ status: 'encerrada', eficaz: true, encerrada_em: '2027-01-11T00:00:00Z', custo: 100 }),
      nc({ status: 'encerrada', eficaz: false, encerrada_em: '2027-01-21T00:00:00Z', custo: 50 }),
    ], '2027-01-10');
    expect(r).toMatchObject({ abertas: 1, vencidas: 1, altas: 1, tempoMedio: 15, eficacia: 50, custo: 150 });
  });
});
