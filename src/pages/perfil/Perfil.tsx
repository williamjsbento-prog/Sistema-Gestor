import { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { Avatar, Botao, CabecalhoPagina, Campo, CampoLinha, Cartao, Entrada, useAviso } from '@/components/ui';
import { NOME_PERFIL } from '@/domain/permissions';
import { normalizarImagem, validarArquivoImagem } from '@/lib/imagem';
import { problemaSenha } from '@/lib/seguranca';

export function Perfil() {
  const { eu } = useEu();
  const { salvo, erro } = useAviso();
  const foto = useRef<HTMLInputElement>(null);
  const [senha, setSenha] = useState('');

  const enviarFoto = async (f?: File) => {
    if (!f) return;
    const problema = validarArquivoImagem(f);
    if (problema) return erro(problema);
    try {
      // Redesenha em PNG 256 px: remove o EXIF (a localização GPS que fotos de celular trazem).
      const url = await store.enviarArquivo(`fotos/${eu.id}/foto.png`, await normalizarImagem(f, { lado: 256, quadrada: true }));
      await store.atualizar('usuarios', { id: eu.id }, { foto_url: url }); salvo();
    } catch (e) { erro((e as Error).message); }
  };

  return (
    <>
      <CabecalhoPagina titulo="Meu perfil" subtitulo={`${NOME_PERFIL[eu.perfil]} · ${eu.email}`} />
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        <Cartao className="space-y-3">
          <div className="flex items-center gap-3">
            <Avatar nome={eu.nome} foto={eu.foto_url} tamanho={64} />
            <input ref={foto} type="file" accept=".png,.jpg,.jpeg,.webp" hidden onChange={(e) => enviarFoto(e.target.files?.[0])} />
            <Botao variante="secundario" onClick={() => foto.current?.click()}><Camera size={16} /> Trocar foto</Botao>
          </div>
          <Campo rotulo="Nome"><CampoLinha className="!border-borda !py-2" valor={eu.nome} salvar={(v) => store.atualizar('usuarios', { id: eu.id }, { nome: v })} /></Campo>
          <Campo rotulo="Cargo"><CampoLinha className="!border-borda !py-2" valor={eu.cargo} salvar={(v) => store.atualizar('usuarios', { id: eu.id }, { cargo: v || null })} /></Campo>
        </Cartao>
        <Cartao>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            const problema = problemaSenha(senha, eu.email);
            if (problema) return erro(problema);
            await store.trocarSenha(senha).then(() => { setSenha(''); salvo(); }).catch((x) => erro(x.message));
          }}>
            <Campo rotulo="Nova senha"><Entrada type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
            <Botao type="submit">Trocar senha</Botao>
          </form>
        </Cartao>
      </div>
    </>
  );
}
