/**
 * Markdown simples e SEGURO para o conteúdo dos documentos: monta elementos React
 * (nunca innerHTML), então nenhum HTML ou script digitado é executado.
 * Suporta: # títulos, listas (- e 1.), **negrito**, *itálico*, `código`, > citação, --- e tabelas com |.
 */
import type { ReactNode } from 'react';

function inline(t: string, k = 0): ReactNode[] {
  const out: ReactNode[] = []; const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let ultimo = 0; let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(t))) {
    if (m.index > ultimo) out.push(t.slice(ultimo, m.index));
    const x = m[0];
    if (x.startsWith('**')) out.push(<strong key={`${k}-${i++}`}>{x.slice(2, -2)}</strong>);
    else if (x.startsWith('`')) out.push(<code key={`${k}-${i++}`} className="rounded bg-fundo px-1 text-[0.9em]">{x.slice(1, -1)}</code>);
    else out.push(<em key={`${k}-${i++}`}>{x.slice(1, -1)}</em>);
    ultimo = m.index + x.length;
  }
  if (ultimo < t.length) out.push(t.slice(ultimo));
  return out;
}

export function Markdown({ texto }: { texto: string }) {
  const linhas = texto.replace(/\r/g, '').split('\n');
  const blocos: ReactNode[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    if (!l.trim()) continue;
    const h = /^(#{1,3})\s+(.*)$/.exec(l);
    if (h) {
      const cls = ['mt-5 mb-2 text-xl font-semibold text-marinho', 'mt-4 mb-2 text-lg font-semibold text-marinho', 'mt-3 mb-1 font-semibold'][h[1].length - 1];
      const Tag = (['h2', 'h3', 'h4'] as const)[h[1].length - 1];
      blocos.push(<Tag key={i} className={cls}>{inline(h[2], i)}</Tag>); continue;
    }
    if (/^-{3,}$/.test(l.trim())) { blocos.push(<hr key={i} className="my-4 border-borda" />); continue; }
    if (/^\s*[-*]\s+/.test(l) || /^\s*\d+[.)]\s+/.test(l)) {
      const ordenada = /^\s*\d+[.)]\s+/.test(l); const itens: string[] = [];
      while (i < linhas.length && (ordenada ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/).test(linhas[i])) itens.push(linhas[i++].replace(/^\s*([-*]|\d+[.)])\s+/, ''));
      i--;
      const Lista = ordenada ? 'ol' : 'ul';
      blocos.push(<Lista key={i} className={`my-2 space-y-1 pl-6 ${ordenada ? 'list-decimal' : 'list-disc'}`}>{itens.map((t, j) => <li key={j}>{inline(t, j)}</li>)}</Lista>);
      continue;
    }
    if (l.startsWith('>')) { blocos.push(<blockquote key={i} className="my-2 border-l-4 border-lavanda pl-3 text-texto-sec">{inline(l.replace(/^>\s?/, ''), i)}</blockquote>); continue; }
    if (l.trim().startsWith('|')) {
      const linhasTab: string[][] = [];
      while (i < linhas.length && linhas[i].trim().startsWith('|')) {
        const cel = linhas[i++].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (!cel.every((c) => /^:?-{2,}:?$/.test(c))) linhasTab.push(cel);
      }
      i--;
      const [cab, ...corpo] = linhasTab;
      blocos.push(
        <div key={i} className="my-3 overflow-x-auto"><table className="w-full border-collapse text-sm">
          <thead><tr>{cab.map((c, j) => <th key={j} className="border border-borda bg-fundo px-2 py-1 text-left">{inline(c, j)}</th>)}</tr></thead>
          <tbody>{corpo.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j} className="border border-borda px-2 py-1">{inline(c, j)}</td>)}</tr>)}</tbody>
        </table></div>,
      );
      continue;
    }
    const par: string[] = [l];
    while (i + 1 < linhas.length && linhas[i + 1].trim() && !/^(#|>|\||\s*[-*]\s|\s*\d+[.)]\s|-{3,})/.test(linhas[i + 1])) par.push(linhas[++i]);
    blocos.push(<p key={i} className="my-2 leading-relaxed">{inline(par.join(' '), i)}</p>);
  }
  return <div className="text-sm text-gray-800">{blocos.length ? blocos : <p className="italic text-texto-sec">Sem conteúdo.</p>}</div>;
}
