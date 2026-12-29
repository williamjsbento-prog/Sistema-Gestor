import { useRef, useState } from 'react';
import { Upload, Trash2, Crop } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { Botao, Campo, CampoLinha, Cartao, useAviso } from '@/components/ui';
import { LogoEmpresa } from '@/components/layout/LogoEmpresa';
import { normalizarImagem, validarArquivoImagem } from '@/lib/imagem';
import { codigoDe, RE_CODIGO } from '@/lib/identificadores';

export function AbaEmpresa() {
  const { empresa } = useEu();
  const { salvo, erro } = useAviso();
  const input = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [quadrado, setQuadrado] = useState(false);

  const escolher = (f?: File) => {
    if (!f) return;
    const problema = validarArquivoImagem(f);
    if (problema) return erro(problema);
    setArquivo(f); setPrevia(URL.createObjectURL(f));
  };

  const enviar = async () => {
    if (!arquivo) return;
    try {
      // Redesenha em PNG: SVG vira bitmap (sem script) e metadados somem.
      const blob = await normalizarImagem(arquivo, { lado: 512, quadrada: quadrado });
      const url = await store.enviarArquivo(`${empresa.id}/logo.png`, blob);
      await store.atualizar('empresas', { id: empresa.id }, { logo_url: url });
      setArquivo(null); setPrevia(null); salvo();
    } catch (e) { erro((e as Error).message); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Cartao>
        <Campo rotulo="Nome da empresa">
          <CampoLinha className="!border-borda !py-2" valor={empresa.nome}
            salvar={async (v) => {
              const nome = v.trim(); const codigo = codigoDe(nome);
              if (!nome || nome === empresa.nome) return;
              if (!RE_CODIGO.test(codigo)) throw new Error('Use ao menos 3 letras ou números.');
              try { await store.atualizar('empresas', { id: empresa.id }, { nome }); }
              catch (e) { throw new Error(/codigo|unique|duplicate/i.test((e as Error).message) ? 'Já existe uma empresa com esse nome.' : (e as Error).message); }
            }} />
        </Campo>
        <p className="-mt-1 text-xs text-texto-sec">A equipe digita este nome para entrar. Se mudar, avise: o nome antigo deixa de funcionar.</p>
      </Cartao>
      <Cartao>
        <p className="mb-3 text-sm font-medium">Logo</p>
        <div className="flex items-center gap-4">
          {previa
            ? <img src={previa} alt="Pré-visualização" className={`h-20 w-20 rounded-lg border border-borda object-${quadrado ? 'cover' : 'contain'}`} />
            : <LogoEmpresa empresa={empresa} tamanho={80} />}
          <div className="space-y-2">
            <input ref={input} type="file" accept=".png,.jpg,.jpeg,.svg" hidden onChange={(e) => escolher(e.target.files?.[0])} />
            {!previa && <Botao variante="secundario" onClick={() => input.current?.click()}><Upload size={16} /> Enviar logo</Botao>}
            {previa && (
              <>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={quadrado} onChange={(e) => setQuadrado(e.target.checked)} /><Crop size={14} /> Recortar quadrado</label>
                <div className="flex gap-2"><Botao onClick={enviar}>Salvar logo</Botao><Botao variante="fantasma" onClick={() => { setPrevia(null); setArquivo(null); }}>Cancelar</Botao></div>
              </>
            )}
            {!previa && empresa.logo_url && (
              <Botao variante="fantasma" onClick={() => store.atualizar('empresas', { id: empresa.id }, { logo_url: null }).then(salvo)}><Trash2 size={16} /> Remover</Botao>
            )}
            <p className="text-xs text-texto-sec">PNG, JPG ou SVG até 2 MB. Aparece na barra lateral, no painel e nas exportações.</p>
          </div>
        </div>
      </Cartao>
    </div>
  );
}
