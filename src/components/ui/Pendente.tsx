import { Hammer } from 'lucide-react';

/** Marca o que ainda será construído na etapa indicada do roteiro. */
export function Pendente({ etapa, itens }: { etapa: number; itens: string[] }) {
  return (
    <div className="mt-4 rounded-card border border-dashed border-borda bg-white p-4 text-sm text-texto-sec">
      <p className="mb-2 flex items-center gap-2 font-medium text-texto"><Hammer size={16} /> A construir na Etapa {etapa}</p>
      <ul className="list-disc space-y-0.5 pl-5">{itens.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  );
}
