import { describe, expect, it } from 'vitest';
import { codigoDe, loginDe, RE_CODIGO, RE_LOGIN } from './identificadores';

describe('identificadores', () => {
  it('código da empresa', () => {
    expect(codigoDe('Ação & Cia Ltda')).toBe('acao-cia-ltda');
    expect(RE_CODIGO.test(codigoDe('Padaria São João'))).toBe(true);
    expect(RE_CODIGO.test('ab')).toBe(false);
  });
  it('login', () => {
    expect(loginDe('Joana Silva')).toBe('joana.silva');
    expect(loginDe('ana.souza@x.com')).toBe('ana.souza');
    expect(RE_LOGIN.test(loginDe('José'))).toBe(true);
  });
});
