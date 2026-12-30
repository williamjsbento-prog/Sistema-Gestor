import { describe, expect, it } from 'vitest';
import { adivinharMapa, analisarClientes, calcularDre, calcularFluxo, converterLinhas, dataBr, faixaVencimento, lerCsv, linhaCabecalho, numeroBr } from './financas';

describe('Finanças: leitura do arquivo', () => {
  it('entende números no formato brasileiro', () => {
    expect(numeroBr('R$ 1.234,56')).toBe(1234.56);
    expect(numeroBr('-1.234,56')).toBe(-1234.56);
    expect(numeroBr('(350,00)')).toBe(-350);
    expect(numeroBr('1234.5')).toBe(1234.5);
    expect(numeroBr('1.234.567')).toBe(1234567);
    expect(numeroBr('150,00 D')).toBe(-150);
    expect(numeroBr('abc')).toBeNull();
    expect(numeroBr(99.9)).toBe(99.9);
  });
  it('entende datas brasileiras, ISO e do Excel', () => {
    expect(dataBr('10/12/2026')).toBe('2026-12-10');
    expect(dataBr('5/1/26')).toBe('2026-01-05');
    expect(dataBr('2026-12-01')).toBe('2026-12-01');
    expect(dataBr(46000)).toBe('2025-12-09');
    expect(dataBr('12/2026')).toBe('2026-12-01');
    expect(dataBr('31/02/2026')).toBeNull();
  });
  it('lê CSV com ; e aspas, e acha o cabeçalho depois do título', () => {
    const l = lerCsv('Relatório financeiro\n\nData;Descrição;Valor;Categoria\n01/12/2026;"Aluguel; sala 2";-3.500,00;Aluguel\n');
    expect(l[2]).toEqual(['01/12/2026', 'Aluguel; sala 2', '-3.500,00', 'Aluguel']);
    expect(linhaCabecalho(l)).toBe(1);
  });
  it('sugere as colunas pelos nomes', () => {
    const m = adivinharMapa(['Data Vencimento', 'Histórico', 'Valor (R$)', 'Situação', 'Data Pagamento', 'Fornecedor', 'Plano de contas']);
    expect(m).toMatchObject({ vencimento: 0, descricao: 1, valor: 2, status: 3, pagamento: 4, pessoa: 5, categoria: 6 });
  });
  it('modelo do consultório: atendimento é competência, convênio é o cliente e o nome do paciente nunca é sugerido', () => {
    const m = adivinharMapa(['id_atendimento', 'data_atendimento', 'paciente_nome', 'convenio', 'procedimento', 'valor_liquido', 'data_pagamento']);
    expect(m).toMatchObject({ documento: 0, competencia: 1, pessoa: 3, valor: 5, pagamento: 6 });
    expect(Object.values(m)).not.toContain(2);
  });
});

describe('Finanças: conversão sem duplicidade', () => {
  const linhas = [
    ['Data', 'Descrição', 'Valor', 'Pago em', 'Cliente'],
    ['01/12/2026', 'Consulta', '200,00', '01/12/2026', 'Maria Souza'],
    ['01/12/2026', 'Consulta', '200,00', '01/12/2026', 'Maria Souza'],
    ['05/12/2026', 'Aluguel', '-3.500,00', '', ''],
    ['', 'Total', '9999', '', ''],
    ['xx', 'Sem data', '10', '', ''],
  ];
  it('converte, anonimiza o cliente e diferencia linhas iguais', () => {
    const { validas, erros } = converterLinhas(linhas, 0, { competencia: 0, descricao: 1, valor: 2, pagamento: 3, pessoa: 4, tipoFixo: 'sinal' });
    expect(validas).toHaveLength(3);
    expect(validas[0]).toMatchObject({ tipo: 'receita', valor: 200, status: 'pago', competencia: '2026-12-01' });
    expect(validas[0].pessoa).toMatch(/^Cliente [0-9A-Z]{6}$/);
    expect(validas[0].chave).not.toBe(validas[1].chave);
    expect(validas[2]).toMatchObject({ tipo: 'despesa', valor: 3500, status: 'aberto' });
    expect(erros).toEqual([{ linha: 6, motivo: 'sem nenhuma data válida' }]);
    // a mesma planilha de novo gera as mesmas chaves (a importação atualiza em vez de duplicar)
    expect(converterLinhas(linhas, 0, { competencia: 0, descricao: 1, valor: 2, pagamento: 3, pessoa: 4, tipoFixo: 'sinal' }).validas.map((v) => v.chave)).toEqual(validas.map((v) => v.chave));
  });
  it('guarda o nome só quando pedido', () => {
    const { validas } = converterLinhas(linhas, 0, { competencia: 0, descricao: 1, valor: 2, pessoa: 4, tipoFixo: 'sinal', guardarNome: true });
    expect(validas[0].pessoa).toBe('Maria Souza');
  });
});

describe('Finanças: DRE, fluxo, contas e clientes', () => {
  const cats = [{ id: 'rec', grupo: 'receita_bruta' as const }, { id: 'imp', grupo: 'deducoes' as const }, { id: 'alu', grupo: 'administrativas' as const }, { id: 'inv', grupo: 'investimentos' as const }];
  const L = (o: object) => ({ tipo: 'receita', valor: 0, competencia: null, vencimento: null, pagamento: null, status: 'pago', categoria_id: null, ...o }) as never;
  const lancs = [
    L({ valor: 10000, competencia: '2026-03-10', pagamento: '2026-04-05', categoria_id: 'rec', pessoa: 'A' }),
    L({ tipo: 'despesa', valor: 600, competencia: '2026-03-31', pagamento: '2026-04-20', categoria_id: 'imp' }),
    L({ tipo: 'despesa', valor: 3500, competencia: '2026-03-01', vencimento: '2026-03-10', status: 'aberto', categoria_id: 'alu' }),
    L({ tipo: 'despesa', valor: 2000, competencia: '2026-03-15', pagamento: '2026-03-15', categoria_id: 'inv' }),
    L({ valor: 500, competencia: '2026-03-20', status: 'cancelado', categoria_id: 'rec' }),
    L({ valor: 1000, competencia: '2026-05-01', vencimento: '2026-05-10', status: 'aberto', pessoa: 'B' }),
  ];
  it('DRE por competência, sem cancelados, investimento fora do resultado', () => {
    const d = calcularDre(lancs, cats, 2026);
    const v = (id: string) => d.linhas.find((l) => l.id === id)!;
    expect(v('receita_bruta').valores[2]).toBe(10000);
    expect(v('receita_liquida').valores[2]).toBe(9400);
    expect(v('liquido').valores[2]).toBe(5900);
    expect(v('sem_cat_receita').valores[4]).toBe(1000);
    expect(v('investimentos').total).toBe(-2000);
    expect(d.lucroLiquido).toBe(6900);
    expect(d.margemLiquida).toBe(62.7);
  });
  it('fluxo de caixa pelo pagamento; previsto pelo vencimento', () => {
    const f = calcularFluxo(lancs, 2026);
    expect(f[3]).toMatchObject({ entradas: 10000, saidas: 600, saldo: 9400 });
    expect(f[2]).toMatchObject({ saidas: 2000, aPagar: 3500 });
    expect(f[4].aReceber).toBe(1000);
    expect(f[11].acumulado).toBe(10000 - 600 - 2000 - 3500 + 1000);
  });
  it('faixas de vencimento e clientes com curva ABC', () => {
    expect(['2026-12-01', '2026-12-30', '2027-01-03', '2027-01-20', '2027-03-01', null].map((d) => faixaVencimento(d, '2026-12-30')))
      .toEqual(['vencido', 'hoje', 'sete', 'trinta', 'depois', 'sem_data']);
    const c = analisarClientes(lancs, '2026-06-01', 2026);
    expect(c.clientes.map((x) => [x.pessoa, x.classe])).toEqual([['A', 'A'], ['B', 'B']]);
    expect(c.clientes[1]).toMatchObject({ aberto: 1000, vencido: 1000 });
    expect(c.concentracaoTop5).toBe(100);
  });
});
