import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { Botao, Cartao, Entrada, useAviso } from '@/components/ui';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';

type Conferido = { consultoria: string | null; cliente: string; consultor: string | null; apoio: string | null };
const dataHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

/** Administrador do cliente: aprova (com código) e encerra o acesso de uma consultoria. */
export function AbaConsultoria() {
  const { empresa } = useEu();
  const { erro, feito } = useAviso();
  const { dados } = useTabela('consultoria_clientes');
  const ativos = dados.filter((c) => c.cliente_empresa_id === empresa.id && c.vinculo_status === 'ativo');
  const [codigo, setCodigo] = useState('');
  const [conf, setConf] = useState<Conferido | null>(null);

  const conferir = async (e: React.FormEvent) => {
    e.preventDefault();
    try { setConf(await store.rpc<Conferido>('consultoria_conferir_codigo', { p_codigo: codigo })); } catch (er) { setConf(null); erro(textoErro(er)); }
  };
  const aceitar = async () => {
    try { await store.rpc('consultoria_aceitar', { p_codigo: codigo }); setConf(null); setCodigo(''); feito('Acesso aprovado. A consultoria aparece no menu Consultoria.'); } catch (er) { erro(textoErro(er)); }
  };
  const encerrar = async (id: string, nome: string | null) => {
    if (!confirm(`Encerrar o acesso de ${nome ?? 'a consultoria'}? Vocês deixam de ver o diagnóstico aqui, e a consultoria não recebe mais nada da empresa.`)) return;
    try { await store.rpc('consultoria_encerrar_vinculo', { p_cliente: id }); feito('Acesso encerrado.'); } catch (er) { erro(textoErro(er)); }
  };

  if (empresa.consultoria) return <Cartao className="mt-4 max-w-2xl text-sm text-texto-sec">Esta empresa é a consultoria. Gere os códigos de vínculo na ficha de cada cliente, no menu Consultoria.</Cartao>;
  return (
    <div className="mt-4 grid max-w-3xl gap-4">
      <Cartao>
        <h3 className="mb-1 font-semibold">Aprovar uma consultoria</h3>
        <p className="mb-3 text-sm text-texto-sec">Cole o código que a consultoria enviou. Com o acesso aprovado, todos da empresa acompanham o diagnóstico, os achados e as expectativas no menu Consultoria. A consultoria não vê os seus KPIs, planos nem documentos. O acesso fica registrado no histórico e pode ser encerrado a qualquer momento.</p>
        <form onSubmit={conferir} className="flex flex-wrap gap-2">
          <Entrada className="!w-64 font-mono uppercase" maxLength={20} value={codigo} onChange={(e) => { setCodigo(e.target.value); setConf(null); }} placeholder="XXXX-XXXX-XXXX" />
          <Botao type="submit" variante="secundario" disabled={codigo.trim().length < 6}>Conferir código</Botao>
        </form>
        {conf && (
          <div className="mt-3 rounded-lg border border-primary bg-lavanda p-3 text-sm">
            <p><b>{conf.consultoria}</b> pede acesso para acompanhar <b>{conf.cliente}</b>.</p>
            {(conf.consultor || conf.apoio) && <p className="text-texto-sec">Consultores: {[conf.consultor, conf.apoio].filter(Boolean).join(' e ')}.</p>}
            <div className="mt-2 flex gap-2"><Botao onClick={aceitar}><ShieldCheck size={15} className="mr-1 inline" />Aprovar acesso</Botao><Botao variante="secundario" onClick={() => setConf(null)}>Cancelar</Botao></div>
          </div>
        )}
      </Cartao>
      <Cartao>
        <h3 className="mb-2 font-semibold">Consultorias com acesso</h3>
        {ativos.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 border-t border-borda py-2 text-sm first:border-0">
            <div className="flex-1"><p className="font-medium">{c.consultora_nome}</p><p className="text-xs text-texto-sec">Aprovado por {c.vinculo_aprovado_por ?? '—'} em {dataHora(c.vinculo_aprovado_em)}</p></div>
            <Botao variante="secundario" onClick={() => encerrar(c.id, c.consultora_nome)}>Encerrar acesso</Botao>
          </div>
        ))}
        {!ativos.length && <p className="text-sm text-texto-sec">Nenhuma consultoria tem acesso.</p>}
      </Cartao>
    </div>
  );
}
