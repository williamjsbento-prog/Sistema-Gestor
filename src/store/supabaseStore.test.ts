import { describe, expect, it } from 'vitest';
import { verificarChavePublica } from './supabaseStore';

const jwt = (role: string) => `x.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.y`;

describe('chave do Supabase no front-end', () => {
  it('aceita a chave pública', () => {
    expect(() => verificarChavePublica(jwt('anon'))).not.toThrow();
    expect(() => verificarChavePublica('sb_publishable_abc')).not.toThrow();
  });
  it('recusa a chave secreta (ignora toda a RLS)', () => {
    expect(() => verificarChavePublica(jwt('service_role'))).toThrow(/service_role/);
    expect(() => verificarChavePublica('sb_secret_abc')).toThrow(/secreta/);
  });
});
