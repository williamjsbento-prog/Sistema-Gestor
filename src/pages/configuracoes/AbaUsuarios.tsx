import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { Avatar, Botao, Cadeado, Campo, CampoLinha, Cartao, Entrada, Modal, Selecao, Selo, useAviso } from '@/components/ui';
import { NOME_PERFIL } from '@/domain/permissions';
import { dentroDoLimite, temRecurso, textoUso } from '@/domain/planos';
import type { Perfil } from '@/types/db';

export function AbaUsuarios() {
  const { eu, plano } = useEu();
  const { dados: usuarios } = useTabela('usuarios');
  const { dados: convites } = useTabela('convites');
  const { dados: setores } = useTabela('setores');
  const { salvo, erro } = useAviso();
  const [convidando, setConvidando] = useState(false);

  const pendentes = convites.filter((c) => !c.aceito_em);
  const ativos = usuarios.filter((u) => u.ativo && !u.exemplo).length + pendentes.length;
  const podeConvidar = dentroDoLimite(plano, 'usuarios', ativos);

  const perfisPermitidos: Perfil[] = temRecurso(plano, 'perfisGestorLeitor') ? ['admin', 'gestor', 'membro', 'leitor'] : ['admin', 'membro'];
  const opPerfil = perfisPermitidos.map((p) => ({ valor: p, rotulo: NOME_PERFIL[p] }));
  const opSetor = [{ valor: '', rotulo: '—' }, ...setores.map((s) => ({ valor: s.id, rotulo: s.nome }))];

  return (
    <Cartao className="overflow-x-auto p-0">
      <div className="flex items-center justify-between p-4">
        <span className="text-sm text-texto-sec">{textoUso(plano, 'usuarios', ativos)}</span>
        {podeConvidar
          ? <Botao onClick={() => setConvidando(true)}><UserPlus size={16} /> Convidar usuário</Botao>
          : <Cadeado travado inline />}
      </div>
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-fundo text-left text-texto-sec">
          <tr><th className="p-3">Nome</th><th className="p-3">Usuário</th><th className="p-3">E-mail</th><th className="p-3">Cargo</th><th className="p-3">Setor</th><th className="p-3">Perfil</th><th className="p-3">Situação</th><th className="p-3" /></tr>
        </thead>
        <tbody>
          {usuarios.map((u) => (
            <tr key={u.id} className="border-t border-borda">
              <td className="flex items-center gap-2 p-3"><Avatar nome={u.nome} foto={u.foto_url} tamanho={28} />{u.nome}</td>
              <td className="p-3"><CampoLinha valor={u.login} salvar={(v) => store.atualizar('usuarios', { id: u.id }, { login: v.trim().toLowerCase() })} /></td>
              <td className="p-3 text-texto-sec">{u.email}</td>
              <td className="p-3"><CampoLinha valor={u.cargo} salvar={(v) => store.atualizar('usuarios', { id: u.id }, { cargo: v || null })} /></td>
              <td className="p-3"><CampoLinha tipo="select" opcoes={opSetor} valor={u.setor_id ?? ''} salvar={(v) => store.atualizar('usuarios', { id: u.id }, { setor_id: v || null })} /></td>
              <td className="p-3"><CampoLinha tipo="select" opcoes={opPerfil} valor={u.perfil} desabilitado={u.id === eu.id} salvar={(v) => store.atualizar('usuarios', { id: u.id }, { perfil: v as Perfil })} /></td>
              <td className="p-3"><Selo texto={u.ativo ? 'Ativo' : 'Desativado'} /></td>
              <td className="p-3 text-right">
                {u.id !== eu.id && (
                  <Botao variante="fantasma" onClick={() => store.atualizar('usuarios', { id: u.id }, { ativo: !u.ativo }).then(salvo).catch((e) => erro(e.message))}>
                    {u.ativo ? 'Desativar' : 'Reativar'}
                  </Botao>
                )}
              </td>
            </tr>
          ))}
          {pendentes.map((c) => (
            <tr key={c.id} className="border-t border-borda text-texto-sec">
              <td className="p-3">{c.nome}</td><td className="p-3 text-texto-sec">—</td><td className="p-3">{c.email}</td><td className="p-3">—</td>
              <td className="p-3">{setores.find((s) => s.id === c.setor_id)?.nome ?? '—'}</td>
              <td className="p-3">{NOME_PERFIL[c.perfil]}</td><td className="p-3"><Selo texto="Convite pendente" /></td>
              <td className="p-3 text-right"><Botao variante="fantasma" onClick={() => store.remover('convites', { id: c.id })}>Cancelar</Botao></td>
            </tr>
          ))}
        </tbody>
      </table>
      <ModalConvite aberto={convidando} onFechar={() => setConvidando(false)} perfis={opPerfil} setores={opSetor} />
    </Cartao>
  );
}

function ModalConvite({ aberto, onFechar, perfis, setores }: {
  aberto: boolean; onFechar: () => void; perfis: { valor: string; rotulo: string }[]; setores: { valor: string; rotulo: string }[];
}) {
  const [f, setF] = useState({ email: '', nome: '', perfil: 'membro', setor_id: '' });
  const { salvo, erro } = useAviso();
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = await store.rpc<string>('criar_convite', { p_email: f.email, p_nome: f.nome, p_perfil: f.perfil, p_setor: f.setor_id || null });
      // Dispara o e-mail pela Edge Function "convidar" (supabase/functions/convidar).
      // O link do e-mail é montado no servidor (SITE_URL), nunca a partir de algo enviado pelo navegador.
      await store.funcao('convidar', { convite_id: id });
      salvo(); onFechar(); setF({ email: '', nome: '', perfil: 'membro', setor_id: '' });
    } catch (err) { erro((err as Error).message); }
  };
  return (
    <Modal titulo="Convidar usuário" aberto={aberto} onFechar={onFechar}>
      <form onSubmit={enviar} className="space-y-3">
        <Campo rotulo="E-mail" obrigatorio><Entrada type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Campo>
        <Campo rotulo="Nome" obrigatorio><Entrada required value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Perfil"><Selecao value={f.perfil} onChange={(e) => setF({ ...f, perfil: e.target.value })}>{perfis.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}</Selecao></Campo>
          <Campo rotulo="Setor"><Selecao value={f.setor_id} onChange={(e) => setF({ ...f, setor_id: e.target.value })}>{setores.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}</Selecao></Campo>
        </div>
        <p className="text-xs text-texto-sec">A pessoa recebe um e-mail e define a senha no primeiro acesso.</p>
        <div className="flex justify-end"><Botao type="submit">Enviar convite</Botao></div>
      </form>
    </Modal>
  );
}
