import { useMemo, useState } from 'react';
import { CheckCircle2, FileUp, ShieldCheck, Upload } from 'lucide-react';
import { Botao, Cartao, Selecao, cx, useAviso } from '@/components/ui';
import { CAMPOS, GRUPOS, adivinharMapa, assinatura, converterLinhas, lerCsv, linhaCabecalho, semAcento, type CampoArquivo, type MapaColunas } from '@/domain/financas';
import { fmtData, fmtMoeda } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { FinanceiroCategoria, FinanceiroDepara, FinanceiroModelo } from '@/types/db';
import { garantirPlano } from './Cadastros';

const LOTE = 1000;
const MAX_LINHAS = 50000;
const MAX_BYTES = 15 * 1024 * 1024;

/** Lê o arquivo: CSV (UTF-8 ou Windows-1252) ou planilha .xlsx (todas as abas). */
async function lerArquivo(f: File): Promise<{ abas: { nome: string; linhas: unknown[][] }[] }> {
  const nome = f.name.toLowerCase();
  if (nome.endsWith('.xls')) throw new Error('Arquivo .xls antigo: abra no Excel e use "Salvar como" .xlsx ou CSV.');
  if (nome.endsWith('.xlsx')) {
    const { default: lerXlsx } = await import('read-excel-file/universal-single-thread');
    const abas = await lerXlsx(f);
    return { abas: abas.map((a) => ({ nome: a.sheet, linhas: a.data as unknown[][] })) };
  }
  const buf = await f.arrayBuffer();
  let texto = new TextDecoder('utf-8').decode(buf);
  if (texto.includes('\uFFFD')) texto = new TextDecoder('windows-1252').decode(buf);
  return { abas: [{ nome: f.name, linhas: lerCsv(texto) }] };
}
const celula = (v: unknown) => (v instanceof Date ? fmtData(v.toISOString().slice(0, 10)) : v == null ? '' : String(v));

export function Importar({ clienteId, cats, deparas, modelos, aoConcluir }: {
  clienteId: string | null; cats: FinanceiroCategoria[]; deparas: FinanceiroDepara[]; modelos: FinanceiroModelo[]; aoConcluir: () => void;
}) {
  const { erro, feito } = useAviso();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [abas, setAbas] = useState<{ nome: string; linhas: unknown[][] }[]>([]);
  const [aba, setAba] = useState(0);
  const [cab, setCab] = useState(0);
  const [mapa, setMapa] = useState<MapaColunas>({});
  const [modeloUsado, setModeloUsado] = useState(false);
  const [passo, setPasso] = useState<1 | 2 | 3 | 4>(1);
  const [novasCats, setNovasCats] = useState<Record<string, string>>({}); // origem → categoria_id ('' = deixar sem)
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<{ inseridos: number; atualizados: number; rejeitados: number } | null>(null);

  const linhas = abas[aba]?.linhas ?? [];
  const cabecalho = linhas[cab] ?? [];
  const conv = useMemo(() => (passo >= 3 ? converterLinhas(linhas, cab, mapa) : null), [passo, linhas, cab, mapa]);
  const deparaDe = useMemo(() => new Map(deparas.map((d) => [semAcento(d.origem), d.categoria_id])), [deparas]);
  const catPorNome = useMemo(() => new Map(cats.map((c) => [semAcento(c.nome), c.id])), [cats]);
  const origensNovas = useMemo(() => {
    if (!conv) return [];
    const m = new Map<string, { origem: string; qtd: number; tipo: string }>();
    for (const l of conv.validas) {
      if (!l.categoria_origem) continue;
      const k = semAcento(l.categoria_origem);
      if (deparaDe.has(k) || catPorNome.has(k)) continue;
      const x = m.get(k) ?? { origem: l.categoria_origem, qtd: 0, tipo: l.tipo }; x.qtd++; m.set(k, x);
    }
    return [...m.values()].sort((a, b) => b.qtd - a.qtd);
  }, [conv, deparaDe, catPorNome]);

  const escolher = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_BYTES) return erro('Arquivo maior que 15 MB. Divida por período.');
    setOcupado(true);
    try {
      const r = await lerArquivo(f);
      const i = Math.max(0, r.abas.findIndex((a) => a.linhas.length > 1));
      if (!r.abas[i]?.linhas.length) throw new Error('Não encontrei linhas no arquivo.');
      if (r.abas[i].linhas.length > MAX_LINHAS) throw new Error(`O arquivo tem mais de ${MAX_LINHAS.toLocaleString('pt-BR')} linhas. Divida por período.`);
      setArquivo(f); setAbas(r.abas); trocarAba(r.abas, i); setPasso(2); setResultado(null);
    } catch (e) { erro((e as Error).message || 'Não consegui ler o arquivo.'); }
    finally { setOcupado(false); }
  };
  const trocarAba = (todas: typeof abas, i: number) => {
    setAba(i);
    const c = linhaCabecalho(todas[i].linhas); setCab(c);
    aplicarMapa(todas[i].linhas[c] ?? []);
  };
  const aplicarMapa = (cabLinha: unknown[]) => {
    const salvo = modelos.find((m) => m.assinatura === assinatura(cabLinha));
    setModeloUsado(!!salvo);
    setMapa(salvo ? (salvo.mapa as MapaColunas) : adivinharMapa(cabLinha));
  };
  const mudarCampo = (c: CampoArquivo, v: string) => setMapa((m) => ({ ...m, [c]: v === '' ? undefined : Number(v) }));
  const faltando = CAMPOS.filter((c) => c.obrigatorio && mapa[c.id] === undefined);
  const semData = mapa.competencia === undefined && mapa.vencimento === undefined && mapa.pagamento === undefined;

  const importar = async () => {
    if (!conv || !arquivo) return;
    setOcupado(true);
    try {
      const plano = await garantirPlano(clienteId, cats);
      // grava o de-para escolhido agora (vale para as próximas importações)
      for (const o of origensNovas) {
        const cid = novasCats[semAcento(o.origem)];
        if (cid) await store.inserir('financeiro_depara', { cliente_id: clienteId, origem: o.origem.slice(0, 120), categoria_id: cid }).catch(() => undefined);
      }
      const porNome = new Map(plano.map((c) => [semAcento(c.nome), c.id]));
      const categoriaDe = (origem: string | null) => {
        if (!origem) return null;
        const k = semAcento(origem);
        return deparaDe.get(k) ?? porNome.get(k) ?? (novasCats[k] || null);
      };
      const ass = assinatura(cabecalho);
      const salvo = modelos.find((m) => m.assinatura === ass);
      if (salvo) await store.atualizar('financeiro_modelos', { id: salvo.id }, { mapa: mapa as Record<string, unknown> });
      else await store.inserir('financeiro_modelos', { cliente_id: clienteId, assinatura: ass, mapa: mapa as Record<string, unknown> }).catch(() => undefined);
      const imp = await store.inserir('financeiro_importacoes', {
        cliente_id: clienteId, arquivo: arquivo.name.slice(0, 200), total: conv.validas.length + conv.erros.length, rejeitados: conv.erros.length, erros: conv.erros.slice(0, 300),
      });
      let ins = 0, upd = 0;
      for (let i = 0; i < conv.validas.length; i += LOTE) {
        const lote = conv.validas.slice(i, i + LOTE).map((l) => ({ ...l, categoria_id: categoriaDe(l.categoria_origem) }));
        const r = await store.rpc<{ inseridos: number; atualizados: number }>('financeiro_importar', { p_cliente: clienteId, p_importacao: imp.id, p_linhas: lote });
        ins += r.inseridos; upd += r.atualizados;
      }
      await store.atualizar('financeiro_importacoes', { id: imp.id }, { inseridos: ins, atualizados: upd });
      setResultado({ inseridos: ins, atualizados: upd, rejeitados: conv.erros.length });
      feito('Importação concluída.');
    } catch (e) { erro(textoErro(e)); }
    finally { setOcupado(false); }
  };

  if (resultado) return (
    <Cartao className="max-w-xl text-center">
      <CheckCircle2 className="mx-auto mb-2 text-green-600" size={36} />
      <h3 className="text-lg font-semibold">Importação concluída</h3>
      <p className="mt-1 text-sm">{resultado.inseridos} novos · {resultado.atualizados} atualizados (já existiam) · {resultado.rejeitados} rejeitados</p>
      <div className="mt-4 flex justify-center gap-2">
        <Botao onClick={aoConcluir}>Ver a visão geral</Botao>
        <Botao variante="secundario" onClick={() => { setResultado(null); setArquivo(null); setAbas([]); setPasso(1); setNovasCats({}); }}>Importar outro arquivo</Botao>
      </div>
    </Cartao>
  );

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap gap-2 text-sm">
        {['Arquivo', 'Colunas', 'Conferir', 'Categorias'].map((t, i) => (
          <li key={t} className={cx('rounded-full px-3 py-1', passo === i + 1 ? 'bg-primary text-white' : passo > i + 1 ? 'bg-lavanda text-primary' : 'bg-fundo text-texto-sec')}>{i + 1}. {t}</li>
        ))}
      </ol>

      {passo === 1 && (
        <Cartao>
          <label className={cx('flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed border-borda p-10 text-center hover:border-primary', ocupado && 'opacity-60')}>
            <FileUp size={32} className="text-primary" />
            <span className="font-medium">Escolha o arquivo exportado do sistema financeiro ou a planilha</span>
            <span className="text-sm text-texto-sec">CSV ou Excel (.xlsx), até 15 MB. Uma linha por lançamento: descrição, valor e pelo menos uma data.</span>
            <input type="file" className="hidden" accept=".csv,.txt,.xlsx,.xls" disabled={ocupado} onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <p className="mt-3 flex items-start gap-2 text-xs text-texto-sec"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-green-600" />Importamos só dados financeiros. Nome de paciente e dados clínicos não são importados. O nome de cliente ou fornecedor vira um código anônimo, a menos que você marque para guardar o nome (útil quando o cliente é uma empresa).</p>
        </Cartao>
      )}

      {passo === 2 && (
        <Cartao className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium">{arquivo?.name}</span>
            {abas.length > 1 && <Selecao className="!w-auto" value={aba} onChange={(e) => trocarAba(abas, Number(e.target.value))}>{abas.map((a, i) => <option key={a.nome} value={i}>Aba: {a.nome}</option>)}</Selecao>}
            <label className="flex items-center gap-2">Cabeçalho na linha
              <Selecao className="!w-20" value={cab} onChange={(e) => { const c = Number(e.target.value); setCab(c); aplicarMapa(linhas[c] ?? []); }}>
                {linhas.slice(0, 30).map((_, i) => <option key={i} value={i}>{i + 1}</option>)}
              </Selecao>
            </label>
            {modeloUsado && <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">Layout já conhecido: usei o mapeamento salvo</span>}
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {CAMPOS.map((c) => (
              <label key={c.id} className="text-sm">
                <span className="font-medium">{c.nome}{c.obrigatorio && <span className="text-red-600"> *</span>}</span>
                <Selecao value={mapa[c.id] ?? ''} onChange={(e) => mudarCampo(c.id, e.target.value)}>
                  <option value="">— não tem —</option>
                  {cabecalho.map((h, i) => <option key={i} value={i}>{celula(h) || `Coluna ${i + 1}`}</option>)}
                </Selecao>
                <span className="text-xs text-texto-sec">{c.ajuda}</span>
              </label>
            ))}
          </div>
          <div className="rounded-lg bg-fundo p-3 text-sm">
            <p className="mb-1 font-medium">Como saber se é receita ou despesa?</p>
            <div className="flex flex-wrap gap-4">
              {([['sinal', 'Pelo sinal do valor (negativo = despesa)'], ['coluna', 'Pela coluna Tipo'], ['despesa', 'Tudo é despesa'], ['receita', 'Tudo é receita']] as const).map(([v, r]) => (
                <label key={v} className="flex items-center gap-1.5"><input type="radio" name="tipo" checked={(mapa.tipoFixo ?? 'sinal') === v} onChange={() => setMapa({ ...mapa, tipoFixo: v })} disabled={v === 'coluna' && mapa.tipo === undefined} />{r}</label>
              ))}
            </div>
            {mapa.pessoa !== undefined && (
              <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={!!mapa.guardarNome} onChange={(e) => setMapa({ ...mapa, guardarNome: e.target.checked })} />
                Guardar o nome do cliente/fornecedor (só quando forem empresas; pessoas físicas ficam como código anônimo)</label>
            )}
          </div>
          <Previa linhas={linhas} cab={cab} />
          <div className="flex items-center justify-between gap-2">
            <Botao variante="secundario" onClick={() => setPasso(1)}>Voltar</Botao>
            <span className="text-sm text-red-700">{faltando.length ? `Falta escolher: ${faltando.map((c) => c.nome).join(', ')}.` : semData ? 'Escolha pelo menos uma coluna de data.' : ''}</span>
            <Botao disabled={!!faltando.length || semData} onClick={() => setPasso(3)}>Conferir</Botao>
          </div>
        </Cartao>
      )}

      {passo === 3 && conv && (
        <Cartao className="space-y-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Numero t="Linhas válidas" v={conv.validas.length} />
            <Numero t="Receitas" v={fmtMoeda(conv.validas.filter((l) => l.tipo === 'receita').reduce((s, l) => s + l.valor, 0))} />
            <Numero t="Despesas" v={fmtMoeda(conv.validas.filter((l) => l.tipo === 'despesa').reduce((s, l) => s + l.valor, 0))} />
            <Numero t="Rejeitadas" v={conv.erros.length} alerta={conv.erros.length > 0} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-sm">
              <thead><tr className="bg-fundo text-xs text-texto-sec">{['Tipo', 'Descrição', 'Valor', 'Competência', 'Vencimento', 'Pagamento', 'Situação', 'Categoria no arquivo', 'Pessoa'].map((h) => <th key={h} className="px-2 py-1.5 text-left">{h}</th>)}</tr></thead>
              <tbody>
                {conv.validas.slice(0, 12).map((l) => (
                  <tr key={l.chave} className="border-t border-borda">
                    <td className={cx('px-2 py-1', l.tipo === 'receita' ? 'text-green-700' : 'text-[#7048E8]')}>{l.tipo === 'receita' ? 'Receita' : 'Despesa'}</td>
                    <td className="px-2 py-1">{l.descricao}</td><td className="px-2 py-1 tabular-nums">{fmtMoeda(l.valor)}</td>
                    <td className="px-2 py-1">{fmtData(l.competencia)}</td><td className="px-2 py-1">{fmtData(l.vencimento)}</td><td className="px-2 py-1">{fmtData(l.pagamento)}</td>
                    <td className="px-2 py-1">{{ aberto: 'Em aberto', pago: 'Pago', cancelado: 'Cancelado' }[l.status]}</td><td className="px-2 py-1">{l.categoria_origem ?? '—'}</td><td className="px-2 py-1">{l.pessoa ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {conv.erros.length > 0 && (
            <details className="rounded-lg bg-red-50 p-3 text-sm"><summary className="cursor-pointer font-medium text-red-800">Ver as {conv.erros.length} linhas rejeitadas</summary>
              <ul className="mt-2 max-h-48 overflow-auto text-red-800">{conv.erros.slice(0, 200).map((e) => <li key={e.linha}>Linha {e.linha}: {e.motivo}</li>)}</ul>
            </details>
          )}
          <p className="text-xs text-texto-sec">Importar de novo o mesmo arquivo não duplica: lançamentos com o mesmo nº de documento (ou exatamente iguais) são atualizados.</p>
          <div className="flex justify-between"><Botao variante="secundario" onClick={() => setPasso(2)}>Voltar</Botao><Botao disabled={!conv.validas.length} onClick={() => setPasso(4)}>Continuar</Botao></div>
        </Cartao>
      )}

      {passo === 4 && conv && (
        <Cartao className="space-y-3">
          <h3 className="font-semibold">Ligar as categorias do arquivo ao plano de contas</h3>
          {mapa.categoria === undefined
            ? <p className="text-sm text-texto-sec">O arquivo não tem coluna de categoria. Os lançamentos entram "sem categoria" e você classifica depois na aba Lançamentos.</p>
            : !origensNovas.length
              ? <p className="text-sm text-green-700">Todas as categorias do arquivo já estão ligadas ao plano de contas.</p>
              : <>
                  <p className="text-sm text-texto-sec">{origensNovas.length} categoria{origensNovas.length === 1 ? '' : 's'} nova{origensNovas.length === 1 ? '' : 's'}. A escolha fica salva para as próximas importações. Deixe "sem categoria" para decidir depois.</p>
                  <div className="max-h-[28rem] space-y-1.5 overflow-auto">
                    {origensNovas.map((o) => <LinhaDepara key={o.origem} o={o} cats={cats} valor={novasCats[semAcento(o.origem)] ?? ''} mudar={(v) => setNovasCats((m) => ({ ...m, [semAcento(o.origem)]: v }))} />)}
                  </div>
                </>}
          <div className="flex justify-between"><Botao variante="secundario" onClick={() => setPasso(3)}>Voltar</Botao>
            <Botao disabled={ocupado} onClick={importar}><Upload size={15} className="mr-1 inline" />{ocupado ? 'Importando…' : `Importar ${conv.validas.length} lançamentos`}</Botao></div>
        </Cartao>
      )}
    </div>
  );
}

function LinhaDepara({ o, cats, valor, mudar }: { o: { origem: string; qtd: number; tipo: string }; cats: FinanceiroCategoria[]; valor: string; mudar: (v: string) => void }) {
  const porGrupo = GRUPOS.map((g) => ({ g, cs: cats.filter((c) => c.grupo === g.id) })).filter((x) => x.cs.length);
  return (
    <div className="grid items-center gap-2 border-t border-borda pt-1.5 text-sm md:grid-cols-[1fr_22rem]">
      <span><b>{o.origem}</b> <span className="text-xs text-texto-sec">· {o.qtd} lançamento{o.qtd === 1 ? '' : 's'} · {o.tipo}</span></span>
      <Selecao value={valor} onChange={(e) => mudar(e.target.value)} aria-label={`Categoria para ${o.origem}`}>
        <option value="">— sem categoria —</option>
        {porGrupo.map(({ g, cs }) => <optgroup key={g.id} label={g.nome}>{cs.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
      </Selecao>
    </div>
  );
}
const Numero = ({ t, v, alerta }: { t: string; v: string | number; alerta?: boolean }) => (
  <div className={cx('rounded-card border p-3', alerta ? 'border-red-300 bg-red-50' : 'border-borda')}><p className="text-xs text-texto-sec">{t}</p><p className="text-lg font-semibold tabular-nums">{v}</p></div>
);
function Previa({ linhas, cab }: { linhas: unknown[][]; cab: number }) {
  const cols = Math.min(12, Math.max(...linhas.slice(cab, cab + 6).map((l) => l.length)));
  return (
    <div className="overflow-x-auto rounded-lg border border-borda">
      <table className="w-full text-xs">
        <tbody>
          {linhas.slice(cab, cab + 6).map((l, i) => (
            <tr key={i} className={cx('border-t border-borda first:border-0', i === 0 && 'bg-lavanda font-semibold')}>
              {Array.from({ length: cols }, (_, c) => <td key={c} className="max-w-[12rem] truncate px-2 py-1">{celula(l[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

