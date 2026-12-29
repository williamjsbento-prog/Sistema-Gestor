import { describe, expect, it } from 'vitest';
import { ataLocal, extrairDaTranscricao, lerPrazo, mesclarAcoes, pessoaCitada, reuniaoVazia, textoAta, type AcaoSugerida } from './reuniao';
import { canvasDorVazio, duplicarItens, itensNaArea, novoItemQuadro, prioridadeGut, preenchimentoCanvas, apagarItens } from './ferramentas';

const HOJE = '2027-01-06'; // quarta-feira
const pessoas = [{ id: 'ana', nome: 'Ana Ribeiro' }, { id: 'bruno', nome: 'Bruno Carvalho' }, { id: 'bia', nome: 'Beatriz Lima' }];

describe('prazos falados', () => {
  it('datas e expressões', () => {
    expect(lerPrazo('entregar até 15/01', HOJE)).toBe('2027-01-15');
    expect(lerPrazo('até dia 3', HOJE)).toBe('2027-02-03');
    expect(lerPrazo('fazer amanhã', HOJE)).toBe('2027-01-07');
    expect(lerPrazo('fica pra sexta: até sexta-feira', HOJE)).toBe('2027-01-08');
    expect(lerPrazo('até quarta', HOJE)).toBe('2027-01-13');
    expect(lerPrazo('fim do mês', HOJE)).toBe('2027-01-31');
    expect(lerPrazo('sem prazo', HOJE)).toBeNull();
  });
});

describe('pessoas citadas', () => {
  it('pelo primeiro nome, sem confundir palavras', () => {
    expect(pessoaCitada('A Ana vai ligar', pessoas)?.id).toBe('ana');
    expect(pessoaCitada('comprar banana', pessoas)).toBeNull();
    expect(pessoaCitada('Bruno Carvalho fica com isso', pessoas)?.id).toBe('bruno');
  });
});

describe('extração local', () => {
  it('acha decisões e ações com responsável e prazo', () => {
    const r = extrairDaTranscricao('Bom dia a todos. Ficou decidido que o atendimento abre às 7h. A Ana vai revisar o script de atendimento até sexta. O Bruno precisa levantar as reclamações do mês até dia 20. Obrigado.', pessoas, HOJE);
    expect(r.decisoes).toHaveLength(1);
    expect(r.acoes.map((a) => [a.responsavel_id, a.prazo])).toEqual([['ana', '2027-01-08'], ['bruno', '2027-01-20']]);
    expect(r.acoes.every((a) => a.decisao === 'pendente')).toBe(true);
  });
});

describe('ata', () => {
  it('monta o texto só com as ações aceitas', () => {
    const d = { ...reuniaoVazia(HOJE, 'Atrasos no atendimento\nNovo script'), participantes: ['ana'], duracaoSeg: 1800 };
    d.ata = ataLocal(d, ['Ana Ribeiro'], ['Abrir às 7h']);
    d.acoes = [
      { id: '1', o_que: 'Revisar script', por_que: '', responsavel_id: 'ana', responsavel_texto: '', prazo: '2027-01-08', origem: 'texto', decisao: 'aceita' },
      { id: '2', o_que: 'Ideia solta', por_que: '', responsavel_id: null, responsavel_texto: '', prazo: null, origem: 'texto', decisao: 'descartada' },
    ];
    const t = textoAta('Atendimento', d, (id) => (id === 'ana' ? 'Ana Ribeiro' : '—'), (s) => s.split('-').reverse().join('/'));
    expect(t).toContain('Duração: 30:00');
    expect(t).toContain('1. Revisar script — Ana Ribeiro — até 08/01/2027');
    expect(t).not.toContain('Ideia solta');
    expect(d.ata.pontos).toEqual(['Atrasos no atendimento', 'Novo script']);
  });
  it('nova sugestão não apaga o que já foi validado', () => {
    const a = (id: string, o_que: string, decisao: AcaoSugerida['decisao'], origem: AcaoSugerida['origem'] = 'texto'): AcaoSugerida =>
      ({ id, o_que, por_que: '', responsavel_id: null, responsavel_texto: '', prazo: null, origem, decisao });
    const r = mesclarAcoes([a('1', 'Revisar script', 'aceita'), a('2', 'Velha pendente', 'pendente'), a('3', 'Minha', 'pendente', 'manual')],
      [a('4', 'revisar script', 'pendente', 'ia'), a('5', 'Nova', 'pendente', 'ia')]);
    expect(r.map((x) => x.id)).toEqual(['1', '3', '5']);
  });
});

describe('canvas da dor e quadro', () => {
  it('GUT e preenchimento', () => {
    const c = canvasDorVazio('Clientes esperam 40 min');
    expect(preenchimentoCanvas(c)).toBe(11);
    expect(prioridadeGut({ gravidade: 5, urgencia: 4, tendencia: 4 })).toEqual({ pontos: 80, faixa: 'Alta' });
    expect(prioridadeGut({ gravidade: 2, urgencia: 2, tendencia: 2 }).faixa).toBe('Baixa');
  });
  it('seleção por área, duplicar e apagar com as setas', () => {
    const a = novoItemQuadro('nota', 0, 0), b = novoItemQuadro('nota', 300, 0), c = novoItemQuadro('nota', 900, 900);
    const d = { itens: [a, b, c], conectores: [{ id: 's', de: a.id, para: b.id }] };
    expect(itensNaArea(d.itens, { x: -10, y: -10, w: 500, h: 200 })).toEqual([a.id, b.id]);
    const dup = duplicarItens(d, [a.id, b.id]);
    expect(dup.dados.itens).toHaveLength(5); expect(dup.dados.conectores).toHaveLength(2);
    expect(apagarItens(d, [a.id]).conectores).toHaveLength(0);
  });
});
