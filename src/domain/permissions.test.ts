import { describe, expect, it } from 'vitest';
import * as p from './permissions';

const admin = { id: 'a', perfil: 'admin' as const, setor_id: null };
const gestor = { id: 'g', perfil: 'gestor' as const, setor_id: 'S1' };
const membro = { id: 'm', perfil: 'membro' as const, setor_id: 'S1' };
const leitor = { id: 'l', perfil: 'leitor' as const, setor_id: 'S1' };

describe('permissões', () => {
  it('configurações e estratégia só admin', () => {
    expect(p.podeConfigurar(admin)).toBe(true);
    expect([gestor, membro, leitor].some(p.podeConfigurar)).toBe(false);
    expect(p.podeEditarEstrategia(gestor)).toBe(false);
  });
  it('gestor edita só o próprio setor', () => {
    expect(p.podeEditarKpi(gestor, { setor_id: 'S1' })).toBe(true);
    expect(p.podeEditarKpi(gestor, { setor_id: 'S2' })).toBe(false);
    expect(p.podeEditarKpi(admin, { setor_id: 'S2' })).toBe(true);
    expect(p.podeEditarKpi(membro, { setor_id: 'S1' })).toBe(false);
  });
  it('lançar KPI: membro só se responsável', () => {
    expect(p.podeLancarKpi(membro, { setor_id: 'S1', responsavel_id: 'm' })).toBe(true);
    expect(p.podeLancarKpi(membro, { setor_id: 'S1', responsavel_id: 'x' })).toBe(false);
    expect(p.podeLancarKpi(leitor, { setor_id: 'S1', responsavel_id: 'l' })).toBe(false);
  });
  it('editar ação: membro se responsável ou apoio', () => {
    const ini = { setor_id: 'S2' };
    expect(p.podeEditarAcao(membro, { responsavel_id: 'm', apoio_id: null }, ini)).toBe(true);
    expect(p.podeEditarAcao(membro, { responsavel_id: 'x', apoio_id: 'm' }, ini)).toBe(true);
    expect(p.podeEditarAcao(membro, { responsavel_id: 'x', apoio_id: null }, ini)).toBe(false);
    expect(p.podeEditarAcao(gestor, { responsavel_id: 'x', apoio_id: null }, ini)).toBe(false);
    expect(p.podeEditarAcao(leitor, { responsavel_id: 'l', apoio_id: null }, ini)).toBe(false);
  });
});
