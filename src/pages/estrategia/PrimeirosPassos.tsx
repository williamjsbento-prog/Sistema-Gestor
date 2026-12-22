import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { Botao, Campo, Entrada, Selecao, Texto, useAviso } from '@/components/ui';
import { LogoEmpresa } from '@/components/layout/LogoEmpresa';
import { normalizarImagem, validarArquivoImagem } from '@/lib/imagem';

const PASSOS = ['Logo da empresa', 'Missão, Visão e Valores', '3 objetivos', '1 KPI', '1 plano de ação'];
const K_PASSO = 'gestor:assistente:passo';

/** Assistente de primeiros passos: pode ser pulado e retomado (o passo fica salvo). */
export function PrimeirosPassos() {
  const { eu, empresa } = useEu();
  const navegar = useNavigate();
  const { erro } = useAviso();
  const [passo, setPasso] = useState(() => Number(localStorage.getItem(K_PASSO) ?? 0));
  const { dados: perspectivas } = useTabela('perspectivas');
  const { dados: objetivos } = useTabela('objetivos');

  const [mvv, setMvv] = useState({ missao: '', visao: '', valores: '' });
  const [objs, setObjs] = useState(['', '', '']);
  const [kpi, setKpi] = useState({ nome: '', referencia: 'Maior Melhor', meta: '' });
  const [plano, setPlano] = useState({ nome: '', problema: '' });

  const ir = (n: number) => { localStorage.setItem(K_PASSO, String(n)); setPasso(n); };
  const terminar = async () => {
    localStorage.removeItem(K_PASSO);
    await store.atualizar('usuarios', { id: eu.id }, { assistente_concluido: true });
    navegar('/estrategia');
  };
  const pular = async () => { await store.atualizar('usuarios', { id: eu.id }, { assistente_concluido: true }); navegar('/'); };

  const avancar = async () => {
    try {
      if (passo === 1 && (mvv.missao || mvv.visao)) {
        await store.atualizar('identidade', { empresa_id: empresa.id }, { missao: mvv.missao || null, visao: mvv.visao || null });
        const nomes = mvv.valores.split(/[,\n]/).map((v) => v.trim()).filter(Boolean);
        for (const [i, nome] of nomes.entries()) await store.inserir('valores', { nome, ordem: i });
      }
      if (passo === 2) {
        const ordenadas = [...perspectivas].sort((a, b) => a.ordem - b.ordem);
        for (const [i, titulo] of objs.entries()) {
          if (titulo.trim()) await store.inserir('objetivos', { titulo: titulo.trim(), perspectiva_id: ordenadas[i % ordenadas.length].id, responsavel_id: eu.id });
        }
      }
      if (passo === 3 && kpi.nome) {
        const k = await store.inserir('kpis', { nome: kpi.nome, referencia: kpi.referencia as 'Maior Melhor', responsavel_id: eu.id, objetivo_id: objetivos[0]?.id ?? null });
        if (kpi.meta) await store.inserir('kpi_lancamentos', { kpi_id: k.id, ano: new Date().getFullYear(), mes: new Date().getMonth() + 1, meta: Number(kpi.meta) });
      }
      if (passo === 4) {
        if (plano.nome) {
          const ini = await store.inserir('iniciativas', { tipo: 'plano', codigo: 'PA001', nome: plano.nome, objetivo_problema: plano.problema || null, responsavel_id: eu.id });
          if (objetivos[0]) await store.inserir('iniciativa_objetivos', { iniciativa_id: ini.id, objetivo_id: objetivos[0].id });
        }
        return terminar();
      }
      ir(passo + 1);
    } catch (e) { erro((e as Error).message); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-marca p-4">
      <div className="w-full max-w-xl rounded-card bg-white p-6 shadow-2xl">
        <div className="mb-1 flex justify-between text-xs text-texto-sec"><span>Passo {passo + 1} de 5</span><button onClick={pular} className="hover:underline">Pular por agora</button></div>
        <div className="mb-5 h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full bg-marca transition-all" style={{ width: `${((passo + 1) / 5) * 100}%` }} /></div>
        <h1 className="mb-4 text-xl font-semibold">{PASSOS[passo]}</h1>

        {passo === 0 && (
          <div className="flex items-center gap-4">
            <LogoEmpresa empresa={empresa} tamanho={72} />
            <label className="cursor-pointer">
              <input type="file" hidden accept=".png,.jpg,.jpeg,.svg" onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) return;
                const problema = validarArquivoImagem(f);
                if (problema) return erro(problema);
                try {
                  const url = await store.enviarArquivo(`${empresa.id}/logo.png`, await normalizarImagem(f, { lado: 512 }));
                  await store.atualizar('empresas', { id: empresa.id }, { logo_url: url });
                } catch (x) { erro((x as Error).message); }
              }} />
              <span className="inline-flex items-center gap-2 rounded-lg border border-borda px-3.5 py-2 text-sm"><Upload size={16} /> Enviar logo</span>
            </label>
          </div>
        )}
        {passo === 1 && (
          <div className="space-y-3">
            <Campo rotulo="Missão" ajuda={<span className="text-xs font-normal text-texto-sec">— por que a empresa existe</span>}><Texto value={mvv.missao} onChange={(e) => setMvv({ ...mvv, missao: e.target.value })} /></Campo>
            <Campo rotulo="Visão" ajuda={<span className="text-xs font-normal text-texto-sec">— onde quer chegar</span>}><Texto value={mvv.visao} onChange={(e) => setMvv({ ...mvv, visao: e.target.value })} /></Campo>
            <Campo rotulo="Valores (separados por vírgula)"><Entrada value={mvv.valores} onChange={(e) => setMvv({ ...mvv, valores: e.target.value })} placeholder="Ética, Foco no cliente, Inovação" /></Campo>
          </div>
        )}
        {passo === 2 && (
          <div className="space-y-3">
            {objs.map((o, i) => (
              <Campo key={i} rotulo={`Objetivo ${i + 1}`}><Entrada value={o} placeholder={['Aumentar a receita', 'Encantar clientes', 'Melhorar processos'][i]} onChange={(e) => setObjs(objs.map((x, j) => (j === i ? e.target.value : x)))} /></Campo>
            ))}
          </div>
        )}
        {passo === 3 && (
          <div className="space-y-3">
            <Campo rotulo="Nome do KPI"><Entrada value={kpi.nome} placeholder="Ex.: NPS de Clientes" onChange={(e) => setKpi({ ...kpi, nome: e.target.value })} /></Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Referência"><Selecao value={kpi.referencia} onChange={(e) => setKpi({ ...kpi, referencia: e.target.value })}><option>Maior Melhor</option><option>Menor Melhor</option></Selecao></Campo>
              <Campo rotulo="Meta"><Entrada type="number" value={kpi.meta} onChange={(e) => setKpi({ ...kpi, meta: e.target.value })} /></Campo>
            </div>
          </div>
        )}
        {passo === 4 && (
          <div className="space-y-3">
            <Campo rotulo="Nome do plano"><Entrada value={plano.nome} placeholder="Ex.: Recuperar NPS" onChange={(e) => setPlano({ ...plano, nome: e.target.value })} /></Campo>
            <Campo rotulo="Qual problema ele resolve?"><Texto value={plano.problema} onChange={(e) => setPlano({ ...plano, problema: e.target.value })} /></Campo>
          </div>
        )}

        <div className="mt-6 flex justify-between">
          <Botao variante="fantasma" disabled={passo === 0} onClick={() => ir(passo - 1)}>Voltar</Botao>
          <Botao onClick={avancar}>{passo === 4 ? 'Concluir' : 'Continuar'}</Botao>
        </div>
      </div>
    </div>
  );
}
