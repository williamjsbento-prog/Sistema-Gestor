/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import { arvorePorGestor, eventos, historicoSalarial, idade, perfilEscolar, salarioAtual, tempoDeCasa } from './rh';

const C = (o: object): any => ({ id: 'x', nome: 'X', nascimento: null, admissao: null, situacao: 'ativo', tipo_contrato: 'clt', gestor_id: null, escolaridade: null, formacoes: [], ...o });

describe('RH', () => {
  it('tempo de casa e idade', () => {
    expect(tempoDeCasa('2024-09-15', '2026-12-30')).toBe('2 anos e 3 meses');
    expect(tempoDeCasa('2026-12-01', '2026-12-30')).toBe('menos de 1 mês');
    expect(tempoDeCasa('2025-12-30', '2026-12-30')).toBe('1 ano');
    expect(idade('1990-12-31', '2026-12-30')).toBe(35);
  });
  it('salário vigente e histórico com % de reajuste', () => {
    const s = [{ colaborador_id: 'a', vigencia: '2025-01-01', valor: 3000 }, { colaborador_id: 'a', vigencia: '2026-03-01', valor: 3300 }, { colaborador_id: 'a', vigencia: '2027-01-01', valor: 3500 }];
    expect(salarioAtual(s, 'a', '2026-12-30')?.valor).toBe(3300);
    expect(historicoSalarial(s, 'a').map((x) => x.variacao)).toEqual([6.1, 10, null]);
  });
  it('calendário: aniversário, tempo de empresa, experiência CLT e lembretes', () => {
    const colabs = [
      C({ id: 'a', nome: 'Ana', nascimento: '1990-01-10', admissao: '2024-01-20' }),
      C({ id: 'b', nome: 'Bia', admissao: '2026-12-01' }),
      C({ id: 'c', nome: 'Caio', admissao: '2026-12-01', tipo_contrato: 'pj' }),
      C({ id: 'd', nome: 'Davi', nascimento: '1990-01-05', situacao: 'desligado' }),
    ];
    const ev = eventos(colabs, [{ id: 'l', data: '2027-01-15', titulo: 'ASO da Ana', tipo: 'exame', colaborador_id: 'a' } as never], '2027-01-01', '2027-03-31');
    expect(ev.map((e) => [e.data, e.tipo])).toEqual([
      ['2027-01-10', 'aniversario'], ['2027-01-14', 'experiencia'], ['2027-01-15', 'exame'], ['2027-01-20', 'empresa'], ['2027-02-28', 'experiencia'],
    ]);
    expect(ev[3].titulo).toBe('Ana: 3 anos de empresa');
  });
  it('perfil escolar e organograma por gestor', () => {
    const colabs = [
      C({ id: 'g', nome: 'Gerente', escolaridade: 'pos', formacoes: [{ tipo: 'curso', curso: 'Liderança' }] }),
      C({ id: 'r', nome: 'Recepção', gestor_id: 'g', escolaridade: 'medio' }),
      C({ id: 'd', nome: 'Dentista', gestor_id: 'g', escolaridade: 'superior' }),
      C({ id: 'x', nome: 'Saiu', situacao: 'desligado', escolaridade: 'superior' }),
    ];
    const p = perfilEscolar(colabs);
    expect(p).toMatchObject({ total: 3, pctSuperior: 67, certificacoes: 1, semInformacao: 0 });
    const arv = arvorePorGestor(colabs.slice(0, 3));
    expect(arv.map((n) => n.c.id)).toEqual(['g']);
    expect(arv[0].filhos.map((n) => n.c.nome)).toEqual(['Dentista', 'Recepção']);
  });
});
