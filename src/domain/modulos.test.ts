import { describe, expect, it } from 'vitest';
import { moduloDaRota, temModulo } from './modulos';

describe('Acesso por módulo', () => {
  const r = [{ modulo: 'financas' as const, usuarios: ['ger'] }];
  it('sem restrição vale para todos; com restrição só os listados e o Administrador', () => {
    expect(temModulo(r, { id: 'x', perfil: 'gestor' }, 'kpis')).toBe(true);
    expect(temModulo(r, { id: 'x', perfil: 'gestor' }, 'financas')).toBe(false);
    expect(temModulo(r, { id: 'ger', perfil: 'membro' }, 'financas')).toBe(true);
    expect(temModulo(r, { id: 'adm', perfil: 'admin' }, 'financas')).toBe(true);
  });
  it('descobre o módulo pela rota', () => {
    expect(moduloDaRota('/kpis/123')).toBe('kpis');
    expect(moduloDaRota('/nao-conformidades')).toBe('nao_conformidades');
    expect(moduloDaRota('/')).toBeNull();
    expect(moduloDaRota('/configuracoes')).toBeNull();
  });
});
