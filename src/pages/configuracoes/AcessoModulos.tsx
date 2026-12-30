import { useState } from 'react';
import { Lock, LockOpen, ShieldCheck } from 'lucide-react';
import { useTabela } from '@/hooks/useTabela';
import { useEu } from '@/auth/AuthProvider';
import { Botao, Cartao, Modal, cx, useAviso } from '@/components/ui';
import { MODULOS, PROTEGIDOS_NO_BANCO, type ModuloId } from '@/domain/modulos';
import { NOME_PERFIL } from '@/domain/permissions';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { ModuloRestrito } from '@/types/db';

/** Configurações › Níveis e módulos: restringir um módulo a pessoas escolhidas. */
export function AcessoModulos() {
  const { eu, empresa } = useEu();
  const { erro, feito } = useAviso();
  const { dados: restricoes } = useTabela('modulos_restritos');
  const { dados: usuarios } = useTabela('usuarios', { empresa_id: empresa.id });
  const ativos = usuarios.filter((u) => u.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const [editando, setEditando] = useState<ModuloId | null>(null);
  const nome = (id: string) => ativos.find((u) => u.id === id)?.nome;
  const admin = eu.perfil === 'admin';

  const liberar = async (r: ModuloRestrito) => {
    if (!confirm(`Liberar ${MODULOS.find((m) => m.id === r.modulo)?.nome} para todos (conforme o perfil de cada um)?`)) return;
    try { await store.remover('modulos_restritos', { id: r.id }); feito('Módulo liberado.'); } catch (e) { erro(textoErro(e)); }
  };
  return (
    <Cartao className="!p-0">
      <div className="border-b border-borda p-4">
        <h3 className="font-semibold">Acesso por módulo</h3>
        <p className="text-sm text-texto-sec">Liberado: cada um vê conforme o próprio perfil. Restrito: só o Administrador e as pessoas escolhidas veem o módulo (some do menu dos demais).</p>
      </div>
      <table className="w-full text-sm">
        <tbody>
          {MODULOS.map((m) => {
            const r = restricoes.find((x) => x.modulo === m.id);
            const pessoas = (r?.usuarios ?? []).map(nome).filter(Boolean) as string[];
            return (
              <tr key={m.id} className="border-t border-borda first:border-0">
                <td className="w-48 px-4 py-2.5 font-medium">{m.nome}
                  {PROTEGIDOS_NO_BANCO.includes(m.id) && <span title="Também protegido no banco de dados" className="ml-1 inline-flex align-middle text-green-700"><ShieldCheck size={14} /></span>}
                </td>
                <td className="px-2 py-2.5">
                  {r ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"><Lock size={11} />Restrito</span>
                      {pessoas.length ? pessoas.map((p) => <span key={p} className="rounded-full bg-lavanda px-2 py-0.5 text-xs text-primary">{p}</span>)
                        : <span className="text-xs text-texto-sec">só o Administrador</span>}
                    </span>
                  ) : <span className="text-texto-sec">Liberado conforme o perfil</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">
                  {admin && <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setEditando(m.id)}>{r ? 'Pessoas' : 'Restringir'}</button>}
                  {admin && r && <button type="button" className="ml-3 inline-flex items-center gap-1 text-sm text-texto-sec hover:text-texto" onClick={() => liberar(r)}><LockOpen size={13} />Liberar</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {editando && (
        <EscolherPessoas modulo={editando} atual={restricoes.find((x) => x.modulo === editando)} pessoas={ativos.filter((u) => u.perfil !== 'admin')}
          onFechar={() => setEditando(null)} />
      )}
    </Cartao>
  );
}

function EscolherPessoas({ modulo, atual, pessoas, onFechar }: { modulo: ModuloId; atual?: ModuloRestrito; pessoas: { id: string; nome: string; perfil: keyof typeof NOME_PERFIL }[]; onFechar: () => void }) {
  const { erro, feito } = useAviso();
  const [sel, setSel] = useState<string[]>(atual?.usuarios ?? []);
  const nomeModulo = MODULOS.find((m) => m.id === modulo)?.nome;
  const salvar = async () => {
    try {
      if (atual) await store.atualizar('modulos_restritos', { id: atual.id }, { usuarios: sel, atualizado_em: new Date().toISOString() });
      else await store.inserir('modulos_restritos', { modulo, usuarios: sel });
      feito(`${nomeModulo}: acesso restrito a ${sel.length ? `${sel.length} pessoa${sel.length === 1 ? '' : 's'}` : 'só o Administrador'}.`);
      onFechar();
    } catch (e) { erro(textoErro(e)); }
  };
  return (
    <Modal titulo={`Quem acessa ${nomeModulo}`} aberto onFechar={onFechar}>
      <p className="mb-3 text-sm text-texto-sec">Os Administradores sempre têm acesso. Marque as demais pessoas que podem usar o módulo; dentro dele, cada uma continua com o próprio perfil.</p>
      <div className="max-h-80 space-y-1 overflow-auto">
        {pessoas.map((p) => (
          <label key={p.id} className={cx('flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-fundo', sel.includes(p.id) && 'bg-lavanda/60')}>
            <input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} />
            <span className="flex-1">{p.nome}</span><span className="text-xs text-texto-sec">{NOME_PERFIL[p.perfil]}</span>
          </label>
        ))}
        {!pessoas.length && <p className="text-sm text-texto-sec">Não há outras pessoas cadastradas.</p>}
      </div>
      <div className="mt-4 flex justify-end gap-2"><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao onClick={salvar}><Lock size={14} className="mr-1 inline" />Salvar restrição</Botao></div>
    </Modal>
  );
}
