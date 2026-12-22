import { iniciais } from '@/lib/format';
import { urlImagemSegura } from '@/lib/seguranca';
import type { Empresa } from '@/types/db';

/** Logo da empresa, ou as iniciais se não houver logo. */
export function LogoEmpresa({ empresa, tamanho = 40 }: { empresa: Pick<Empresa, 'nome' | 'logo_url'>; tamanho?: number }) {
  const src = urlImagemSegura(empresa.logo_url);
  return src
    ? <img src={src} referrerPolicy="no-referrer" alt={empresa.nome} className="rounded-lg bg-white object-contain" style={{ width: tamanho, height: tamanho }} />
    : <span className="inline-flex items-center justify-center rounded-lg bg-marca font-bold text-white" style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.38 }}>{iniciais(empresa.nome)}</span>;
}
