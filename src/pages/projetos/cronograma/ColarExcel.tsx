import { useState } from 'react';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, Modal, useAviso } from '@/components/ui';
import { lerColagem, type LinhaColada } from '@/domain/cronograma';
import { fmtData } from '@/lib/format';
import { textoErro } from '../dados';

const EXEMPLO = 'EAP\tNome da tarefa\tDuração\tInício\tAntecessoras\tResponsável\n1\tPlanejamento\t\t\t\t\n1.1\tLevantar requisitos\t5 dias\t04/01/2027\t\t\n1.2\tAprovar escopo\t0\t\t2\t\n2\tExecução\t\t\t\t\n2.1\tImplantar\t2 semanas\t\t3\t';

/** Colar linhas do Excel, Project ou ProjectLibre e criar a hierarquia de uma vez. */
export function ColarExcel({ aberto, onFechar, importar }: {
  aberto: boolean; onFechar: () => void; importar: (l: LinhaColada[], pessoas: { id: string; nome: string }[]) => Promise<number>;
}) {
  const n = useNomes();
  const { feito, erro } = useAviso();
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const linhas = lerColagem(texto).slice(0, 500);

  async function criar() {
    setEnviando(true);
    try {
      const q = await importar(linhas, n.usuarios.filter((u) => u.ativo));
      feito(`${q} tarefa(s) criadas.`); setTexto(''); onFechar();
    } catch (e) { erro(textoErro(e)); } finally { setEnviando(false); }
  }

  return (
    <Modal titulo="Colar tarefas do Excel / ProjectLibre" aberto={aberto} onFechar={onFechar} largura="max-w-3xl">
      <p className="mb-2 text-sm text-texto-sec">
        Copie as linhas na planilha (com ou sem cabeçalho) e cole abaixo com <kbd className="rounded border px-1">Ctrl+V</kbd>.
        Entendemos as colunas <b>EAP, Nome, Duração, Início, Término, Antecessoras, Responsável e % concluído</b>.
        Os níveis vêm da EAP (1, 1.1, 1.1.1) ou dos espaços antes do nome. Antecessoras usam o número da linha colada.
      </p>
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={7} spellCheck={false}
        placeholder="Cole aqui…" aria-label="Texto colado"
        className="w-full rounded-lg border border-borda p-2 font-mono text-xs focus:border-primary focus:outline-none" />
      <button className="mt-1 text-xs text-primary hover:underline" onClick={() => setTexto(EXEMPLO)}>Usar um exemplo</button>
      {linhas.length > 0 && (
        <div className="mt-3 max-h-64 overflow-auto rounded-lg border border-borda">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-fundo text-texto-sec"><tr><th className="px-2 py-1 text-left">#</th><th className="px-2 py-1 text-left">Tarefa</th><th className="px-2 py-1">Duração</th><th className="px-2 py-1">Início</th><th className="px-2 py-1">Antec.</th><th className="px-2 py-1 text-left">Responsável</th></tr></thead>
            <tbody>{linhas.map((l, i) => (
              <tr key={i} className="border-t border-borda">
                <td className="px-2 py-1 text-texto-sec">{i + 1}</td>
                <td className="px-2 py-1" style={{ paddingLeft: 8 + l.nivel * 14 }}>{l.marco ? '◆ ' : ''}{l.nome}</td>
                <td className="px-2 py-1 text-center">{l.duracao ?? '—'}</td>
                <td className="px-2 py-1 text-center">{fmtData(l.inicio)}</td>
                <td className="px-2 py-1 text-center">{l.antecessoras ?? ''}</td>
                <td className="px-2 py-1">{l.responsavel ?? ''}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Botao variante="secundario" onClick={onFechar}>Cancelar</Botao>
        <Botao disabled={!linhas.length || enviando} onClick={criar}>{enviando ? 'Criando…' : `Criar ${linhas.length || ''} tarefa(s)`}</Botao>
      </div>
    </Modal>
  );
}
