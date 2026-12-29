import { describe, expect, it } from 'vitest';
import {
  fimPorDuracao, folgas, formatarAntecessoras, lerAntecessoras, lerColagem, lerData, montarArvore, reprogramar,
  resumoMae, somarUteis, uteisEntre, usoPorSemana, segundaDe, type Dep, type TarefaC,
} from './cronograma';

const t = (id: string, p: Partial<TarefaC> = {}): TarefaC => ({
  id, o_que: id, inicio: null, fim: null, pct_conclusao: 0, status: 'Não Iniciado', ordem: 0,
  responsavel_id: null, pai_id: null, duracao_dias: null, marco: false, ...p,
});
const dep = (acao_id: string, antecessora_id: string, tipo: Dep['tipo'] = 'TI', defasagem_dias = 0): Dep => ({ acao_id, antecessora_id, tipo, defasagem_dias });

describe('dias úteis', () => {
  // 2027-01-01 é sexta-feira
  it('soma pulando fim de semana', () => {
    expect(somarUteis('2027-01-01', 1)).toBe('2027-01-04');
    expect(somarUteis('2027-01-04', -1)).toBe('2027-01-01');
    expect(somarUteis('2027-01-02', 0)).toBe('2027-01-04'); // sábado → segunda
  });
  it('conta dias úteis', () => expect(uteisEntre('2027-01-01', '2027-01-08')).toBe(6));
  it('término pela duração', () => {
    expect(fimPorDuracao('2027-01-04', 5)).toBe('2027-01-08');
    expect(fimPorDuracao('2027-01-04', 0)).toBe('2027-01-04');
  });
});

describe('árvore e tarefa-mãe', () => {
  const ts = [
    t('fase', { ordem: 0 }), t('b', { pai_id: 'fase', ordem: 1, inicio: '2027-01-04', fim: '2027-01-08', duracao_dias: 5, pct_conclusao: 100 }),
    t('a', { pai_id: 'fase', ordem: 0, inicio: '2027-01-11', fim: '2027-01-29', duracao_dias: 15, pct_conclusao: 0 }),
    t('solta', { ordem: 1 }),
  ];
  it('EAP numerada e ordem mãe→filhas', () => {
    expect(montarArvore(ts).map((n) => `${n.eap}:${n.t.id}:${n.nivel}`)).toEqual(['1:fase:0', '1.1:a:1', '1.2:b:1', '2:solta:0']);
  });
  it('mãe resume datas e % ponderado pela duração', () => {
    const por = new Map(montarArvore(ts).map((n) => [n.t.id, n]));
    expect(resumoMae('fase', por)).toMatchObject({ inicio: '2027-01-04', fim: '2027-01-29', pct: 25 });
  });
});

describe('reprogramação', () => {
  it('sucessora começa no dia útil seguinte ao término (TI) e mantém a duração', () => {
    const r = reprogramar([
      t('a', { inicio: '2027-01-04', fim: '2027-01-08', duracao_dias: 5 }),
      t('b', { inicio: '2027-01-04', fim: '2027-01-05', duracao_dias: 2 }),
      t('c', { inicio: '2027-01-04', duracao_dias: 3 }),
    ], [dep('b', 'a'), dep('c', 'b', 'TI', 1)]);
    expect(r.get('b')).toEqual({ inicio: '2027-01-11', fim: '2027-01-12' });
    expect(r.get('c')).toEqual({ inicio: '2027-01-14', fim: '2027-01-18' });
    expect(r.has('a')).toBe(false);
  });
  it('II e TT', () => {
    const r = reprogramar([
      t('a', { inicio: '2027-01-04', fim: '2027-01-15', duracao_dias: 10 }),
      t('b', { inicio: '2027-02-01', duracao_dias: 3 }), t('c', { inicio: '2027-02-01', duracao_dias: 2 }),
    ], [dep('b', 'a', 'II', 2), dep('c', 'a', 'TT')]);
    expect(r.get('b')).toEqual({ inicio: '2027-01-06', fim: '2027-01-08' });
    expect(r.get('c')).toEqual({ inicio: '2027-01-14', fim: '2027-01-15' });
  });
  it('não move tarefa concluída', () => {
    const r = reprogramar([t('a', { inicio: '2027-01-04', fim: '2027-01-08' }), t('b', { inicio: '2027-01-04', fim: '2027-01-04', status: 'Concluído' })], [dep('b', 'a')]);
    expect(r.size).toBe(0);
  });
});

describe('caminho crítico', () => {
  it('folga zero no caminho mais longo', () => {
    const f = folgas([
      t('a', { inicio: '2027-01-04', fim: '2027-01-08', duracao_dias: 5 }),
      t('b', { inicio: '2027-01-11', fim: '2027-01-15', duracao_dias: 5 }),
      t('c', { inicio: '2027-01-11', fim: '2027-01-12', duracao_dias: 2 }),
    ], [dep('b', 'a'), dep('c', 'a')]);
    expect(f.get('a')).toBe(0); expect(f.get('b')).toBe(0); expect(f.get('c')).toBe(3);
  });
});

describe('antecessoras em texto', () => {
  it('lê e formata', () => {
    expect(lerAntecessoras('3; 5TI+2; 7ss-1')).toEqual([{ linha: 3, tipo: 'TI', defasagem: 0 }, { linha: 5, tipo: 'TI', defasagem: 2 }, { linha: 7, tipo: 'II', defasagem: -1 }]);
    expect(typeof lerAntecessoras('abc')).toBe('string');
    const linhas: Record<string, number> = { a: 3, b: 5 };
    expect(formatarAntecessoras('x', [dep('x', 'b', 'II', 2), dep('x', 'a')], (id) => linhas[id])).toBe('3;5II+2');
  });
});

describe('colar do Excel', () => {
  it('com cabeçalho e EAP', () => {
    const r = lerColagem('EAP\tNome da tarefa\tDuração\tInício\tTérmino\tAntecessoras\n1\tFase 1\t10 dias\t04/01/2027\t15/01/2027\t\n1.1\tLevantamento\t5d\tseg 04/01/27\t08/01/27\t\n1.2\tAprovação\t0\t\t\t2\n');
    expect(r.map((l) => [l.nivel, l.nome, l.duracao, l.inicio, l.marco, l.antecessoras])).toEqual([
      [0, 'Fase 1', 10, '2027-01-04', false, null], [1, 'Levantamento', 5, '2027-01-04', false, null], [1, 'Aprovação', 0, null, true, '2'],
    ]);
  });
  it('sem cabeçalho, nível pelos espaços', () => {
    const r = lerColagem('Fase A\t3\nPasso 1\t2\n  Sub\t1 semana');
    expect(r.map((l) => [l.nivel, l.nome, l.duracao])).toEqual([[0, 'Fase A', 3], [0, 'Passo 1', 2], [1, 'Sub', 5]]);
  });
  it('datas', () => { expect(lerData('2027-03-01')).toBe('2027-03-01'); expect(lerData('1/3/27')).toBe('2027-03-01'); expect(lerData('x')).toBeNull(); });
});

describe('uso de recursos', () => {
  it('dias por semana por pessoa', () => {
    const u = usoPorSemana([
      t('a', { responsavel_id: 'ana', inicio: '2027-01-06', fim: '2027-01-12' }),
      t('b', { responsavel_id: 'ana', inicio: '2027-01-04', fim: '2027-01-04' }),
    ], ['2027-01-04', '2027-01-11']);
    expect(u.get('ana')).toEqual([4, 2]);
    expect(segundaDe('2027-01-10')).toBe('2027-01-04');
  });
});
