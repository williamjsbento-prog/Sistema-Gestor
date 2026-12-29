import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, X } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, Campo, Entrada, Modal, Selecao, Texto, cx, useAviso } from '@/components/ui';
import { GRAVIDADE_NC, ORIGEM_NC, codigoNc, prazoSugerido } from '@/domain/naoConformidades';
import { hojeISO } from '@/domain/calc';
import { normalizarImagem } from '@/lib/imagem';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { GravidadeNc, OrigemNc } from '@/types/db';

/** Envia a foto (redesenhada em PNG: sem EXIF/GPS) e liga à NC. */
export async function anexarFotoNc(empresaId: string, ncId: string, arquivo: File) {
  if (!/^image\/(png|jpe?g|webp)$/.test(arquivo.type)) throw new Error('Use uma foto PNG, JPG ou WEBP.');
  const blob = await normalizarImagem(arquivo, { lado: 1280 });
  const nome = `foto-${Date.now()}.png`;
  const caminho = `${empresaId}/${ncId}/${nome}`;
  await store.enviarAnexo(caminho, new File([blob], nome, { type: 'image/png' }), 'evidencias');
  await store.atualizar('nao_conformidades', { id: ncId }, { foto_caminho: caminho, foto_nome: arquivo.name.slice(0, 200) });
}

/**
 * Registro em uma tela: o que aconteceu, gravidade, origem, setor, contenção e foto.
 * Tudo o mais (responsável, causa, plano, eficácia) fica para o tratamento.
 */
export function RegistroRapidoNc({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const { eu } = useEu();
  const n = useNomes();
  const navegar = useNavigate();
  const { erro, feito } = useAviso();
  const vazio = { descricao: '', gravidade: 'media' as GravidadeNc, origem: 'processo' as OrigemNc, setor_id: eu.setor_id ?? '',
    data: hojeISO(), local: '', acao_imediata: '' };
  const [f, setF] = useState(vazio);
  const [foto, setFoto] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const fechar = () => { setF(vazio); setFoto(null); onFechar(); };

  async function registrar(e: React.FormEvent, abrir = false) {
    e.preventDefault();
    if (f.descricao.trim().length < 3) return erro('Descreva em poucas palavras o que aconteceu.');
    setEnviando(true);
    try {
      const nc = await store.inserir('nao_conformidades', {
        descricao: f.descricao.trim(), gravidade: f.gravidade, origem: f.origem, setor_id: f.setor_id || null,
        data_ocorrencia: f.data, local: f.local.trim() || null, acao_imediata: f.acao_imediata.trim() || null,
        prazo: prazoSugerido(f.gravidade, f.data),
      });
      if (foto) await anexarFotoNc(eu.empresa_id, nc.id, foto).catch((e2) => erro(`NC registrada, mas a foto não foi enviada: ${textoErro(e2)}`));
      feito(`${codigoNc(nc)} registrada`);
      fechar();
      if (abrir) navegar(`/nao-conformidades/${nc.id}`);
    } catch (e2) { erro(textoErro(e2)); }
    finally { setEnviando(false); }
  }

  return (
    <Modal titulo="Registrar não conformidade" aberto={aberto} onFechar={fechar} largura="max-w-xl">
      <form onSubmit={registrar} className="space-y-4">
        <Campo rotulo="O que aconteceu?" obrigatorio>
          <Texto autoFocus required rows={3} maxLength={4000} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })}
            placeholder="Ex.: Lote 2381 embalado com rótulo de outro produto" />
        </Campo>

        <Campo rotulo="Gravidade">
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(GRAVIDADE_NC) as GravidadeNc[]).map((g) => {
              const cfg = GRAVIDADE_NC[g]; const ativo = f.gravidade === g;
              return (
                <button key={g} type="button" onClick={() => setF({ ...f, gravidade: g })}
                  className={cx('rounded-lg border-2 px-3 py-2.5 text-sm font-medium transition', ativo ? 'text-white' : 'border-borda bg-white hover:bg-fundo')}
                  style={ativo ? { background: cfg.cor, borderColor: cfg.cor } : undefined}>
                  {cfg.rotulo}<span className={cx('block text-[11px] font-normal', ativo ? 'text-white/80' : 'text-texto-sec')}>prazo {cfg.prazoDias} dias</span>
                </button>
              );
            })}
          </div>
        </Campo>

        <Campo rotulo="Origem">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(ORIGEM_NC) as OrigemNc[]).map((o) => (
              <button key={o} type="button" onClick={() => setF({ ...f, origem: o })}
                className={cx('rounded-full border px-3 py-1 text-xs', f.origem === o ? 'border-primary bg-lavanda font-medium text-primary' : 'border-borda hover:bg-fundo')}>
                {ORIGEM_NC[o]}
              </button>
            ))}
          </div>
        </Campo>

        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Setor">
            <Selecao value={f.setor_id} onChange={(e) => setF({ ...f, setor_id: e.target.value })}>
              <option value="">—</option>{n.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Quando"><Entrada type="date" max={hojeISO()} required value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
          <Campo rotulo="Onde"><Entrada maxLength={200} placeholder="Linha 2, loja…" value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} /></Campo>
        </div>

        <Campo rotulo="O que já foi feito na hora? (contenção)">
          <Texto rows={2} maxLength={4000} value={f.acao_imediata} onChange={(e) => setF({ ...f, acao_imediata: e.target.value })}
            placeholder="Ex.: Lote separado e cliente avisado" />
        </Campo>

        <div className="flex items-center gap-2">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" capture="environment" hidden
            onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
          {foto
            ? <span className="inline-flex items-center gap-2 rounded-full bg-lavanda px-3 py-1 text-xs text-primary">
                <Camera size={13} />{foto.name.slice(0, 30)}
                <button type="button" aria-label="Tirar foto" onClick={() => setFoto(null)}><X size={13} /></button>
              </span>
            : <Botao type="button" variante="secundario" onClick={() => input.current?.click()}><Camera size={16} /> Foto (opcional)</Botao>}
        </div>

        <p className="text-xs text-texto-sec">Não inclua dados pessoais sensíveis (ex.: nome ou documento de clientes ou pacientes).</p>

        <div className="flex flex-wrap justify-end gap-2 border-t border-borda pt-4">
          <Botao type="button" variante="fantasma" onClick={fechar}>Cancelar</Botao>
          <Botao type="button" variante="secundario" disabled={enviando} onClick={(e) => registrar(e as unknown as React.FormEvent, true)}>Registrar e tratar</Botao>
          <Botao type="submit" disabled={enviando}>{enviando ? 'Registrando…' : 'Registrar'}</Botao>
        </div>
      </form>
    </Modal>
  );
}
