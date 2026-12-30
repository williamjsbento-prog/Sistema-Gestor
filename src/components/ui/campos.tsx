import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { useAviso } from './Avisos';
import { cx } from './base';

const estilo = 'w-full rounded-lg border border-borda bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20';

export function Campo({ rotulo, ajuda, children, obrigatorio }: { rotulo: ReactNode; ajuda?: ReactNode; children: ReactNode; obrigatorio?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center gap-1 text-sm font-medium text-texto">{rotulo}{obrigatorio && <span className="text-farol-vermelho">*</span>}
        {typeof ajuda === 'string' ? <span className="ml-1 text-xs font-normal text-texto-sec">{ajuda}</span> : ajuda}</span>
      {children}
    </label>
  );
}
export const Entrada = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(estilo, p.className)} />;
export const Texto = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={cx(estilo, p.className)} />;
export const Selecao = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(estilo, p.className)} />;

/**
 * Edição na própria linha: salva sozinho ao sair do campo (ou Enter) e mostra "Salvo".
 * `salvar` recebe o valor novo; erros aparecem como aviso.
 */
export function CampoLinha({ valor, salvar, tipo = 'text', opcoes, desabilitado, placeholder, className }: {
  valor: string | number | null; salvar: (v: string) => Promise<void>; tipo?: 'text' | 'number' | 'date' | 'select';
  opcoes?: { valor: string; rotulo: string }[]; desabilitado?: boolean; placeholder?: string; className?: string;
}) {
  const [v, setV] = useState(valor ?? '');
  const original = useRef(valor ?? '');
  const { salvo, erro } = useAviso();
  useEffect(() => { setV(valor ?? ''); original.current = valor ?? ''; }, [valor]);

  const confirmar = async (novo = v) => {
    if (String(novo) === String(original.current)) return;
    try { await salvar(String(novo)); original.current = novo; salvo(); }
    catch (e) { setV(original.current); erro((e as Error).message); }
  };

  const base = 'w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm hover:border-borda focus:border-primary focus:bg-white focus:outline-none disabled:hover:border-transparent';
  if (desabilitado) {
    const rot = opcoes?.find((o) => o.valor === v)?.rotulo ?? v;
    return <span className={cx('px-1.5 text-sm', className)}>{rot || '—'}</span>;
  }
  if (tipo === 'select') {
    return (
      <select className={cx(base, className)} value={String(v)} onChange={(e) => { setV(e.target.value); confirmar(e.target.value); }}>
        {opcoes?.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
    );
  }
  return (
    <input className={cx(base, className)} type={tipo} value={v} placeholder={placeholder}
      onChange={(e) => setV(e.target.value)} onBlur={() => confirmar()}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
  );
}

/** Texto longo que salva ao sair do campo e mostra "Salvo". */
export function TextoSalvo({ valor, salvar, placeholder, rows = 3, maxLength = 1000, desabilitado }: { valor: string; salvar: (v: string) => Promise<void>; placeholder?: string; rows?: number; maxLength?: number; desabilitado?: boolean }) {
  const [v, setV] = useState(valor);
  const [base, setBase] = useState(valor);
  const { salvo, erro } = useAviso();
  if (valor !== base) { setBase(valor); setV(valor); } // mudou fora daqui (outra aba, outra pessoa)
  if (desabilitado) return <p className="whitespace-pre-wrap text-sm">{valor || <span className="text-texto-sec">—</span>}</p>;
  return (
    <Texto value={v} rows={rows} maxLength={maxLength} placeholder={placeholder} onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v.trim() !== valor.trim()) salvar(v).then(salvo).catch((e) => { setV(valor); erro((e as Error).message); }); }} />
  );
}
