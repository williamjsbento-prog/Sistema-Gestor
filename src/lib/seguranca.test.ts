import { describe, expect, it } from 'vitest';
import { mensagemSegura, problemaSenha, urlImagemSegura, urlSegura } from './seguranca';

describe('política de senha', () => {
  it('exige tamanho, maiúscula, minúscula e número', () => {
    expect(problemaSenha('Curta1')).toMatch(/10 caracteres/);
    expect(problemaSenha('somenteminusculas1')).toMatch(/maiúsculas/);
    expect(problemaSenha('SemNumeroAqui')).toMatch(/números/);
    expect(problemaSenha('Gestor2026Forte')).toBeNull();
  });
  it('não aceita o e-mail dentro da senha', () => {
    expect(problemaSenha('Joana.silva2026', 'joana.silva@x.com')).toMatch(/e-mail/);
  });
});

describe('URLs', () => {
  it('só http(s) vira link', () => {
    expect(urlSegura('javascript:alert(1)')).toBeNull();
    expect(urlSegura(' JavaScript:alert(1)')).toBeNull();
    expect(urlSegura('data:text/html,<script>')).toBeNull();
    expect(urlSegura('https://cursos.exemplo.com/a?b=1')).toBe('https://cursos.exemplo.com/a?b=1');
    expect(urlSegura('não é url')).toBeNull();
  });
  it('imagens: https ou data:image gerada pelo app', () => {
    expect(urlImagemSegura('https://x.supabase.co/storage/v1/object/public/logos/a/logo.png')).toBeTruthy();
    expect(urlImagemSegura('http://rastreador.com/pixel.gif')).toBeNull();
    expect(urlImagemSegura('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(urlImagemSegura('data:image/png;base64,iVBORw0KGgo=')).toBeTruthy();
  });
});

describe('mensagens de erro', () => {
  it('não vaza detalhes do banco', () => {
    const m = mensagemSegura({ message: 'null value in column "empresa_id" of relation "kpis" violates not-null constraint', code: '23502' });
    expect(m).not.toMatch(/empresa_id|kpis/);
  });
  it('traduz permissões e limites', () => {
    expect(mensagemSegura({ message: 'new row violates row-level security policy for table "acoes"', code: '42501' })).toBe('Você não tem permissão para isso.');
    expect(mensagemSegura({ message: 'REFERENCIA_INVALIDA:responsavel_id', code: '42501' })).toMatch(/não pertence/);
  });
  it('mantém as frases de negócio escritas pelo banco', () => {
    expect(mensagemSegura({ message: 'Já existe um convite pendente para este e-mail.', code: 'P0001' })).toBe('Já existe um convite pendente para este e-mail.');
  });
});
