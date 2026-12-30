import { useMemo, useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronRight, Network, Printer, Rows3, Search, Trash2, Users } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { Avatar, Botao, CabecalhoPagina, Campo, Cartao, Entrada, Modal, Selecao, cx, useAviso } from '@/components/ui';
import { NOME_PERFIL } from '@/domain/permissions';
import { arvoreSetores, caminhoSetor } from '@/domain/setores';
import { montarOrganograma, type NoOrganograma } from '@/domain/organograma';
import { normalizarImagem, validarArquivoImagem } from '@/lib/imagem';
import { store } from '@/store';
import { textoErro } from '@/pages/projetos/dados';
import type { Setor, Usuario } from '@/types/db';

type No = NoOrganograma<Setor, Usuario>;
const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function Organograma() {
  const { eu } = useEu();
  const { dados: usuarios } = useTabela('usuarios');
  const { dados: setores } = useTabela('setores');
  const [modo, setModo] = useState<'arvore' | 'lista'>(() => (window.innerWidth < 768 ? 'lista' : 'arvore'));
  const [busca, setBusca] = useState('');
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const [editando, setEditando] = useState<Usuario | null>(null);
  const admin = eu.perfil === 'admin';
  const org = useMemo(() => montarOrganograma(setores, usuarios), [setores, usuarios]);
  const achou = (u: Usuario) => !!busca && normal(`${u.nome} ${u.cargo ?? ''}`).includes(normal(busca));
  const encontrados = busca ? usuarios.filter((u) => u.ativo && achou(u)).length : 0;
  const alternar = (id: string) => setFechados((f) => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const imprimir = () => {
    document.body.classList.add('imprimindo');
    const sair = () => { document.body.classList.remove('imprimindo'); window.removeEventListener('afterprint', sair); };
    window.addEventListener('afterprint', sair);
    window.print();
  };

  const pessoa = (u: Usuario, compacto = false) => (
    <button key={u.id} type="button" disabled={!admin} onClick={() => setEditando(u)} title={admin ? 'Editar foto, cargo e setor' : undefined}
      className={cx('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left', admin && 'hover:bg-lavanda', achou(u) && 'bg-amber-100 ring-2 ring-amber-400')}>
      <Avatar nome={u.nome} foto={u.foto_url} tamanho={compacto ? 32 : 40} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-marinho">{u.nome}</span>
        <span className="block truncate text-xs text-texto-sec">{u.cargo || NOME_PERFIL[u.perfil]}</span>
      </span>
    </button>
  );

  const cartaoSetor = (n: No) => (
    <div className="w-60 overflow-hidden rounded-xl border border-borda bg-white text-left shadow-sm">
      <div className="flex items-center gap-2 px-3 py-2 text-white" style={{ background: n.setor.cor || '#3B5BDB' }}>
        <span className="min-w-0 flex-1 truncate font-semibold">{n.setor.nome}</span>
        <span className="flex items-center gap-1 text-xs opacity-90"><Users size={12} />{n.total}</span>
        {n.filhos.length > 0 && (
          <button type="button" className="nao-imprimir rounded p-0.5 hover:bg-white/20" onClick={() => alternar(n.setor.id)} aria-label={fechados.has(n.setor.id) ? 'Abrir subsetores' : 'Fechar subsetores'}>
            {fechados.has(n.setor.id) ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
          </button>
        )}
      </div>
      <div className="p-1.5">
        {n.pessoas.map((u) => pessoa(u))}
        {!n.pessoas.length && <p className="px-2 py-1.5 text-xs italic text-texto-sec">Ninguém neste setor{n.filhos.length ? ' (veja os subsetores)' : ''}.</p>}
      </div>
    </div>
  );

  const ramo = (n: No) => (
    <li key={n.setor.id}>
      {cartaoSetor(n)}
      {n.filhos.length > 0 && !fechados.has(n.setor.id) && <ul>{n.filhos.map(ramo)}</ul>}
    </li>
  );

  const linhaLista = (n: No, nivel: number): React.ReactNode => (
    <div key={n.setor.id} style={{ marginLeft: nivel * 20 }} className="mb-2">
      <div className="flex items-center gap-2 border-l-4 py-1 pl-2 font-semibold" style={{ borderColor: n.setor.cor || '#3B5BDB' }}>
        {n.setor.nome}<span className="text-xs font-normal text-texto-sec">· {n.total} pessoa{n.total === 1 ? '' : 's'}</span>
      </div>
      <div className="grid gap-1 pl-3 sm:grid-cols-2 lg:grid-cols-3">{n.pessoas.map((u) => pessoa(u, true))}</div>
      {n.filhos.map((f) => linhaLista(f, nivel + 1))}
    </div>
  );

  return (
    <>
      <CabecalhoPagina titulo="Organograma" subtitulo={`${org.totalPessoas} pessoa${org.totalPessoas === 1 ? '' : 's'} em ${setores.length} setor${setores.length === 1 ? '' : 'es'}${admin ? ' · clique numa pessoa para pôr a foto, o cargo e o setor' : ''}`}
        acao={<Botao variante="secundario" onClick={imprimir}><Printer size={15} className="mr-1 inline" />Imprimir</Botao>} />

      <div className="nao-imprimir mb-4 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-texto-sec" />
          <Entrada className="!w-64 pl-8" placeholder="Procurar pessoa ou cargo" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {busca && <span className="text-sm text-texto-sec">{encontrados} encontrada{encontrados === 1 ? '' : 's'}</span>}
        <div className="ml-auto flex rounded-lg border border-borda bg-white p-0.5 text-sm">
          <button type="button" onClick={() => setModo('arvore')} className={cx('flex items-center gap-1 rounded-md px-3 py-1', modo === 'arvore' && 'bg-lavanda font-medium text-primary')}><Network size={14} />Árvore</button>
          <button type="button" onClick={() => setModo('lista')} className={cx('flex items-center gap-1 rounded-md px-3 py-1', modo === 'lista' && 'bg-lavanda font-medium text-primary')}><Rows3 size={14} />Lista</button>
        </div>
      </div>

      <div className="area-impressao">
        {!setores.length && (
          <Cartao className="mb-4 text-center text-sm text-texto-sec">
            Nenhum setor cadastrado. {admin ? 'Crie os setores em Configurações › Setores e ligue cada pessoa ao seu setor em Configurações › Usuários.' : 'Peça ao Administrador para cadastrar os setores.'}
          </Cartao>
        )}
        {modo === 'arvore' && org.raiz.length > 0 && (
          <Cartao className="overflow-x-auto bg-fundo">
            <div className="org-arvore min-w-max py-2"><ul>{org.raiz.map(ramo)}</ul></div>
          </Cartao>
        )}
        {modo === 'lista' && org.raiz.length > 0 && <Cartao>{org.raiz.map((n) => linhaLista(n, 0))}</Cartao>}
        {org.semSetor.length > 0 && (
          <Cartao className="mt-4">
            <h2 className="mb-2 font-semibold">Sem setor <span className="text-sm font-normal text-texto-sec">({org.semSetor.length})</span></h2>
            <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-4">{org.semSetor.map((u) => pessoa(u, true))}</div>
          </Cartao>
        )}
      </div>

      {editando && <EditarPessoa key={editando.id} u={editando} setores={setores} onFechar={() => setEditando(null)} />}
    </>
  );
}

function EditarPessoa({ u, setores, onFechar }: { u: Usuario; setores: Setor[]; onFechar: () => void }) {
  const { erro, feito } = useAviso();
  const arquivo = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState(u.foto_url);
  const [cargo, setCargo] = useState(u.cargo ?? '');
  const [setor, setSetor] = useState(u.setor_id ?? '');
  const [salvando, setSalvando] = useState(false);
  const opcoes = useMemo(() => arvoreSetores(setores).map((s) => ({ id: s.id, nome: caminhoSetor(setores, s.id) })), [setores]);

  async function enviarFoto(f?: File) {
    if (!f) return;
    const problema = validarArquivoImagem(f);
    if (problema) return erro(problema);
    try {
      // Redesenha em PNG 256 px: tira o EXIF (localização GPS das fotos de celular).
      const url = await store.enviarArquivo(`fotos/${u.id}/foto.png`, await normalizarImagem(f, { lado: 256, quadrada: true }));
      await store.atualizar('usuarios', { id: u.id }, { foto_url: url });
      setFoto(url); feito('Foto atualizada.');
    } catch (e) { erro(textoErro(e)); }
  }
  async function tirarFoto() {
    try { await store.atualizar('usuarios', { id: u.id }, { foto_url: null }); setFoto(null); feito('Foto removida.'); } catch (e) { erro(textoErro(e)); }
  }
  async function salvar() {
    setSalvando(true);
    try { await store.atualizar('usuarios', { id: u.id }, { cargo: cargo.trim().slice(0, 100) || null, setor_id: setor || null }); feito('Salvo.'); onFechar(); }
    catch (e) { erro(textoErro(e)); } finally { setSalvando(false); }
  }

  return (
    <Modal titulo={u.nome} aberto onFechar={onFechar}>
      <div className="mb-4 flex items-center gap-4">
        <Avatar nome={u.nome} foto={foto} tamanho={72} />
        <div className="flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={() => arquivo.current?.click()}><Camera size={15} className="mr-1 inline" />{foto ? 'Trocar foto' : 'Pôr foto'}</Botao>
          {foto && <Botao variante="secundario" onClick={tirarFoto}><Trash2 size={15} className="mr-1 inline" />Tirar</Botao>}
          <input ref={arquivo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { void enviarFoto(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </div>
      <div className="grid gap-3">
        <Campo rotulo="Cargo"><Entrada maxLength={100} value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ex.: Coordenadora de Logística" /></Campo>
        <Campo rotulo="Setor">
          <Selecao value={setor} onChange={(e) => setSetor(e.target.value)}>
            <option value="">Sem setor</option>{opcoes.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </Selecao>
        </Campo>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Botao variante="secundario" onClick={onFechar}>Cancelar</Botao>
        <Botao onClick={salvar} disabled={salvando}>Salvar</Botao>
      </div>
    </Modal>
  );
}
