import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ClipboardCopy, Download, ListChecks, Mic, Plus, Printer, Sparkles, Square, Trash2, X } from 'lucide-react';
import { Botao, Cartao, Campo, Entrada, Selecao, Texto, cx, useAviso } from '@/components/ui';
import { useNomes } from '@/hooks/useDadosBase';
import { hojeISO } from '@/domain/calc';
import { novoId } from '@/domain/ferramentas';
import {
  ataLocal, extrairDaTranscricao, fmtDuracao, mesclarAcoes, pessoaCitada, reuniaoVazia, textoAta,
  type AcaoSugerida, type AtaReuniao, type DadosReuniao, type DecisaoAcao,
} from '@/domain/reuniao';
import { fmtData } from '@/lib/format';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import { criarPlanoDaAnalise } from './acoesKaizen';
import type { PropsEditor } from './DetalheFerramenta';

/** Resposta da função kaizen-ia para acao 'reuniao'. */
interface RespostaIA { resumo: string; pontos: string[]; decisoes: string[]; acoes: { o_que: string; por_que: string; responsavel_nome: string; prazo: string | null }[] }

// Reconhecimento de voz do navegador (Chrome/Edge). Não faz parte dos tipos padrão do TypeScript.
type Reconhecedor = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const ClasseVoz = (): (new () => Reconhecedor) | null => {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => Reconhecedor) | null;
};

/** Reunião: grava e transcreve, gera a ata e sugere ações. Só as ações validadas viram plano de ação. */
export function EditorReuniao({ f, inicial, salvar, somenteLeitura, dono }: PropsEditor<DadosReuniao> & { dono: boolean }) {
  const [d, setD] = useState<DadosReuniao>(() => ({ ...reuniaoVazia(hojeISO()), ...inicial }));
  const { usuarios, pessoa } = useNomes();
  const { erro, feito } = useAviso();
  const navegar = useNavigate();
  const [gravando, setGravando] = useState(false);
  const [parcial, setParcial] = useState('');
  const [audio, setAudio] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const atual = useRef(d); atual.current = d;
  const voz = useRef<Reconhecedor | null>(null);
  const gravador = useRef<MediaRecorder | null>(null);
  const relogio = useRef<number>(0);
  const parar = useRef(false);
  const suportaVoz = !!ClasseVoz();

  const mudar = (novo: DadosReuniao) => { setD(novo); salvar(novo); };
  const mudarCampo = <K extends keyof DadosReuniao>(k: K, v: DadosReuniao[K]) => mudar({ ...atual.current, [k]: v });
  const pessoas = usuarios.map((u) => ({ id: u.id, nome: u.nome }));

  useEffect(() => () => { parar.current = true; voz.current?.stop(); gravador.current?.stop(); window.clearInterval(relogio.current); }, []);

  async function iniciar() {
    const C = ClasseVoz();
    if (!C) { erro('Este navegador não transcreve a fala. Use o Chrome ou o Edge, ou cole a transcrição no campo abaixo.'); return; }
    parar.current = false;
    const r = new C(); r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let fim = '', meio = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fim += t; else meio += t;
      }
      setParcial(meio);
      if (fim.trim()) {
        const base = atual.current.transcricao;
        const frase = fim.trim().replace(/^./, (c) => c.toUpperCase());
        mudar({ ...atual.current, transcricao: `${base}${base && !base.endsWith('\n') ? ' ' : ''}${/[.!?]$/.test(frase) ? frase : `${frase}.`}` });
      }
    };
    r.onerror = (e) => { if (e.error === 'not-allowed') { erro('Permita o uso do microfone para gravar.'); parar.current = true; } };
    // O navegador encerra o reconhecimento após um silêncio: religamos até a pessoa parar.
    r.onend = () => { if (!parar.current) try { r.start(); } catch { /* já reiniciado */ } };
    try { r.start(); } catch (e) { erro(textoErro(e)); return; }
    voz.current = r;
    // Áudio fica só neste computador (para baixar); não é enviado a nenhum servidor.
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(fluxo); const partes: Blob[] = [];
      rec.ondataavailable = (e) => partes.push(e.data);
      rec.onstop = () => { fluxo.getTracks().forEach((t) => t.stop()); if (partes.length) setAudio(URL.createObjectURL(new Blob(partes, { type: rec.mimeType }))); };
      rec.start(); gravador.current = rec;
    } catch { /* sem áudio: a transcrição continua */ }
    const t0 = Date.now() - atual.current.duracaoSeg * 1000;
    relogio.current = window.setInterval(() => setD((v) => ({ ...v, duracaoSeg: Math.round((Date.now() - t0) / 1000) })), 1000);
    setGravando(true);
  }
  function encerrar() {
    parar.current = true; voz.current?.stop(); gravador.current?.stop(); window.clearInterval(relogio.current);
    setGravando(false); setParcial(''); salvar(atual.current);
  }

  async function gerar() {
    const base = atual.current;
    if (base.transcricao.trim().length < 20) { erro('Grave a reunião ou cole a transcrição antes de gerar a ata.'); return; }
    setGerando(true); setAviso(null);
    const hoje = hojeISO();
    const nomesPart = base.participantes.map((p) => pessoa(p));
    let ata: AtaReuniao; let novas: AcaoSugerida[];
    try {
      const r = await store.chamar<RespostaIA>('kaizen-ia', {
        acao: 'reuniao', ferramenta_id: f.id, transcricao: base.transcricao.slice(0, 60000), pauta: base.pauta, hoje,
        pessoas: [...nomesPart, ...base.convidados.split(/[,;]/).map((x) => x.trim()).filter(Boolean)],
      });
      ata = { resumo: r.resumo, pontos: r.pontos, decisoes: r.decisoes, geradaPor: 'ia', geradaEm: new Date().toISOString() };
      novas = r.acoes.map((a) => {
        const p = a.responsavel_nome ? pessoaCitada(a.responsavel_nome, pessoas) : null;
        return { id: novoId(), o_que: a.o_que, por_que: a.por_que, responsavel_id: p?.id ?? null, responsavel_texto: p ? p.nome : a.responsavel_nome,
          prazo: a.prazo && /^\d{4}-\d{2}-\d{2}$/.test(a.prazo) ? a.prazo : null, origem: 'ia', decisao: 'pendente' };
      });
    } catch (e) {
      const ex = extrairDaTranscricao(base.transcricao, pessoas, hoje);
      ata = ataLocal(base, nomesPart, ex.decisoes); novas = ex.acoes;
      setAviso(`A IA não respondeu (${textoErro(e)}). Montamos a ata e as sugestões pelo próprio texto: revise com atenção.`);
    }
    mudar({ ...atual.current, ata, acoes: mesclarAcoes(atual.current.acoes, novas) });
    setGerando(false);
  }

  const mudarAcao = (id: string, patch: Partial<AcaoSugerida>) => mudarCampo('acoes', atual.current.acoes.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const decidir = (id: string, decisao: DecisaoAcao) => mudarAcao(id, { decisao });
  const novaAcao = () => mudarCampo('acoes', [...atual.current.acoes, { id: novoId(), o_que: '', por_que: '', responsavel_id: null, responsavel_texto: '', prazo: null, origem: 'manual', decisao: 'aceita' }]);
  const aceitas = d.acoes.filter((a) => a.decisao === 'aceita' && a.o_que.trim());
  const pendentes = d.acoes.filter((a) => a.decisao === 'pendente').length;
  const texto = () => textoAta(f.titulo, d, pessoa, fmtData);

  async function criarPlano() {
    setCriando(true);
    try {
      const id = await criarPlanoDaAnalise(f, `Ações combinadas na reunião "${f.titulo}" de ${fmtData(d.data)}.`,
        aceitas.map((a) => ({ o_que: a.o_que, por_que: a.por_que, responsavel_id: a.responsavel_id, fim: a.prazo })), null);
      feito(`Plano criado com ${aceitas.length} ação(ões).`);
      navegar(`/planos/${id}`);
    } catch (e) { erro(textoErro(e)); setCriando(false); }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.1fr]">
      <div className="space-y-4">
        <Cartao>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Data"><Entrada type="date" value={d.data} disabled={somenteLeitura} onChange={(e) => mudarCampo('data', e.target.value)} /></Campo>
            <Campo rotulo="Local ou link"><Entrada value={d.local} maxLength={200} disabled={somenteLeitura} placeholder="Sala 2, Teams…" onChange={(e) => mudarCampo('local', e.target.value)} /></Campo>
          </div>
          <Campo rotulo="Participantes">
            <div className="flex flex-wrap gap-1.5">
              {usuarios.map((u) => {
                const on = d.participantes.includes(u.id);
                return (
                  <button key={u.id} disabled={somenteLeitura} onClick={() => mudarCampo('participantes', on ? d.participantes.filter((x) => x !== u.id) : [...d.participantes, u.id])}
                    className={cx('rounded-full border px-2.5 py-1 text-xs', on ? 'border-primary bg-lavanda text-primary' : 'border-borda text-texto-sec hover:border-primary')}>
                    {on && <Check size={11} className="mr-1 inline" />}{u.nome}
                  </button>
                );
              })}
            </div>
          </Campo>
          <Campo rotulo="Convidados de fora" ajuda="Separe os nomes por vírgula.">
            <Entrada value={d.convidados} maxLength={500} disabled={somenteLeitura} onChange={(e) => mudarCampo('convidados', e.target.value)} />
          </Campo>
          <Campo rotulo="Pauta" ajuda="Um assunto por linha.">
            <Texto value={d.pauta} maxLength={3000} disabled={somenteLeitura} onChange={(e) => mudarCampo('pauta', e.target.value)} />
          </Campo>
        </Cartao>

        <Cartao>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h3 className="mr-auto font-semibold">Gravação e transcrição</h3>
            <span className="tabular-nums text-sm text-texto-sec">{fmtDuracao(d.duracaoSeg)}</span>
            {!somenteLeitura && (gravando ? (
              <Botao variante="secundario" onClick={encerrar}><Square size={14} className="mr-1.5 inline fill-current text-[#E03131]" />Parar</Botao>
            ) : (
              <Botao onClick={iniciar} disabled={!suportaVoz} title={suportaVoz ? undefined : 'Use o Chrome ou o Edge para transcrever'}><Mic size={15} className="mr-1.5 inline" />{d.transcricao ? 'Continuar gravando' : 'Gravar reunião'}</Botao>
            ))}
          </div>
          {gravando && <p className="mb-2 flex items-center gap-2 text-sm text-[#C92A2A]"><span className="h-2 w-2 animate-pulse rounded-full bg-[#E03131]" />Gravando — fale perto do microfone.</p>}
          {!suportaVoz && <p className="mb-2 text-xs text-texto-sec">Este navegador não transcreve a fala. Você pode colar aqui a transcrição do Teams, Meet ou Zoom.</p>}
          <Texto rows={10} value={d.transcricao + (parcial ? ` ${parcial}…` : '')} disabled={somenteLeitura || gravando} maxLength={60000}
            placeholder="A transcrição aparece aqui enquanto vocês falam. Também dá para colar ou corrigir o texto."
            onChange={(e) => mudarCampo('transcricao', e.target.value)} aria-label="Transcrição" />
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-texto-sec">
            <span>O áudio não é enviado para a internet; só o texto é usado para gerar a ata.</span>
            {audio && <a href={audio} download={`reuniao-${d.data}.webm`} className="ml-auto flex items-center gap-1 text-primary hover:underline"><Download size={13} />Baixar áudio</a>}
          </div>
          {!somenteLeitura && (
            <div className="mt-3 flex justify-end">
              <Botao onClick={gerar} disabled={gerando || gravando}><Sparkles size={15} className="mr-1.5 inline" />{gerando ? 'Gerando…' : d.ata ? 'Gerar de novo' : 'Gerar ata e ações'}</Botao>
            </div>
          )}
        </Cartao>
      </div>

      <div className="space-y-4">
        {aviso && <p className="rounded-card border border-[#FFD8A8] bg-[#FFF4E6] p-3 text-sm text-[#A6510A]">{aviso}</p>}
        <Cartao>
          <div className="mb-2 flex items-center gap-2">
            <h3 className="mr-auto font-semibold">Ata</h3>
            {d.ata && <span className="text-xs text-texto-sec">{d.ata.geradaPor === 'ia' ? 'Gerada com IA' : 'Gerada pelo texto'} · revise antes de enviar</span>}
            <button title="Copiar ata" aria-label="Copiar ata" onClick={() => navigator.clipboard.writeText(texto()).then(() => feito('Ata copiada.'))} className="rounded p-1.5 text-texto-sec hover:bg-lavanda hover:text-primary"><ClipboardCopy size={16} /></button>
            <button title="Imprimir ata" aria-label="Imprimir ata" onClick={() => imprimir(texto())} className="rounded p-1.5 text-texto-sec hover:bg-lavanda hover:text-primary"><Printer size={16} /></button>
          </div>
          {!d.ata ? <p className="text-sm text-texto-sec">Depois da reunião, clique em <b>Gerar ata e ações</b>. Você pode editar tudo.</p> : (
            <div className="space-y-3">
              <Campo rotulo="Resumo"><Texto rows={4} value={d.ata.resumo} disabled={somenteLeitura} maxLength={4000} onChange={(e) => mudarCampo('ata', { ...d.ata!, resumo: e.target.value })} /></Campo>
              <Lista titulo="Assuntos tratados" itens={d.ata.pontos} somenteLeitura={somenteLeitura} mudar={(pontos) => mudarCampo('ata', { ...d.ata!, pontos })} />
              <Lista titulo="Decisões" itens={d.ata.decisoes} somenteLeitura={somenteLeitura} mudar={(decisoes) => mudarCampo('ata', { ...d.ata!, decisoes })} />
            </div>
          )}
        </Cartao>

        <Cartao>
          <div className="mb-1 flex items-center gap-2">
            <h3 className="mr-auto font-semibold">Ações sugeridas</h3>
            {pendentes > 0 && <span className="rounded-full bg-[#FFF4E6] px-2 py-0.5 text-xs font-medium text-[#A6510A]">{pendentes} para validar</span>}
          </div>
          <p className="mb-3 text-xs text-texto-sec">Valide cada uma: só as marcadas como <b>Faz sentido</b> entram no plano de ação.</p>
          <div className="space-y-2">
            {d.acoes.map((a) => (
              <div key={a.id} className={cx('rounded-lg border p-3', a.decisao === 'aceita' ? 'border-[#B2F2BB] bg-[#F4FCF5]' : a.decisao === 'descartada' ? 'border-borda bg-fundo opacity-60' : 'border-borda bg-white')}>
                <Texto rows={2} value={a.o_que} disabled={somenteLeitura} maxLength={500} placeholder="O que será feito" aria-label="O que será feito"
                  className={cx(a.decisao === 'descartada' && 'line-through')} onChange={(e) => mudarAcao(a.id, { o_que: e.target.value })} />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Selecao className="!w-auto min-w-[160px] text-sm" value={a.responsavel_id ?? ''} disabled={somenteLeitura} aria-label="Responsável"
                    onChange={(e) => mudarAcao(a.id, { responsavel_id: e.target.value || null })}>
                    <option value="">{a.responsavel_texto ? `${a.responsavel_texto} (sem cadastro)` : 'Sem responsável'}</option>
                    {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                  </Selecao>
                  <Entrada type="date" className="!w-auto text-sm" value={a.prazo ?? ''} disabled={somenteLeitura} aria-label="Prazo" onChange={(e) => mudarAcao(a.id, { prazo: e.target.value || null })} />
                  <span className="text-[11px] text-texto-sec">{a.origem === 'ia' ? 'sugerida pela IA' : a.origem === 'texto' ? 'encontrada no texto' : 'incluída à mão'}</span>
                  {!somenteLeitura && (
                    <div className="ml-auto flex gap-1">
                      <button onClick={() => decidir(a.id, a.decisao === 'aceita' ? 'pendente' : 'aceita')}
                        className={cx('flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium', a.decisao === 'aceita' ? 'border-[#2F9E44] bg-[#2F9E44] text-white' : 'border-borda hover:border-[#2F9E44] hover:text-[#2F9E44]')}>
                        <Check size={13} />Faz sentido</button>
                      <button onClick={() => decidir(a.id, a.decisao === 'descartada' ? 'pendente' : 'descartada')}
                        className={cx('flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium', a.decisao === 'descartada' ? 'border-texto-sec bg-texto-sec text-white' : 'border-borda hover:border-texto-sec')}>
                        <X size={13} />Descartar</button>
                      {a.origem === 'manual' && <button aria-label="Remover ação" onClick={() => mudarCampo('acoes', d.acoes.filter((x) => x.id !== a.id))} className="rounded p-1 text-texto-sec hover:text-[#E03131]"><Trash2 size={14} /></button>}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {!d.acoes.length && <p className="text-sm text-texto-sec">Nenhuma ação ainda.</p>}
          </div>
          {!somenteLeitura && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-borda pt-3">
              <button onClick={novaAcao} className="flex items-center gap-1 text-sm text-primary hover:underline"><Plus size={14} />Incluir ação</button>
              {f.iniciativa_id ? (
                <button onClick={() => navegar(`/planos/${f.iniciativa_id}`)} className="ml-auto flex items-center gap-1.5 text-sm text-primary hover:underline"><ListChecks size={15} />Ver plano de ação criado</button>
              ) : dono ? (
                <Botao className="ml-auto" disabled={!aceitas.length || criando} onClick={criarPlano}>
                  <ListChecks size={15} className="mr-1.5 inline" />{aceitas.length ? `Criar plano com ${aceitas.length} ação(ões) validada(s)` : 'Valide ações para criar o plano'}
                </Botao>
              ) : <span className="ml-auto text-xs text-texto-sec">Quem criou a reunião cria o plano de ação.</span>}
            </div>
          )}
        </Cartao>
      </div>
    </div>
  );
}

function Lista({ titulo, itens, somenteLeitura, mudar }: { titulo: string; itens: string[]; somenteLeitura: boolean; mudar: (i: string[]) => void }) {
  return (
    <div>
      <p className="mb-1 text-sm font-medium">{titulo}</p>
      <ul className="space-y-1">
        {itens.map((t, i) => (
          <li key={i} className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
            <input value={t} disabled={somenteLeitura} maxLength={500} aria-label={`${titulo} ${i + 1}`} onChange={(e) => mudar(itens.map((x, j) => (j === i ? e.target.value : x)))}
              className="flex-1 rounded border border-transparent px-1 py-0.5 text-sm hover:border-borda focus:border-primary focus:outline-none" />
            {!somenteLeitura && <button aria-label="Remover" onClick={() => mudar(itens.filter((_, j) => j !== i))} className="mt-1 text-texto-sec hover:text-[#E03131]"><X size={13} /></button>}
          </li>
        ))}
      </ul>
      {!somenteLeitura && <button onClick={() => mudar([...itens, ''])} className="mt-1 text-xs text-primary hover:underline">+ adicionar</button>}
    </div>
  );
}

function imprimir(texto: string) {
  const w = window.open('', '_blank', 'width=800,height=900');
  if (!w) return;
  const pre = w.document.createElement('pre');
  pre.textContent = texto;
  pre.style.cssText = 'font: 14px/1.6 Inter, system-ui, sans-serif; white-space: pre-wrap; padding: 32px;';
  w.document.body.appendChild(pre);
  w.document.title = 'Ata de reunião';
  w.print();
}
