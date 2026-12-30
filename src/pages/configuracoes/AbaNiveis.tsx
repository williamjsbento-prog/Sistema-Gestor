import { Cartao } from '@/components/ui';
import { DESCRICAO_PERFIL, NOME_PERFIL, TABELA_ACESSO } from '@/domain/permissions';
import type { Perfil } from '@/types/db';
import { AcessoModulos } from './AcessoModulos';

const PERFIS: Perfil[] = ['admin', 'gestor', 'membro', 'leitor'];

export function AbaNiveis() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PERFIS.map((p) => (
          <Cartao key={p}><p className="font-semibold">{NOME_PERFIL[p]}</p><p className="mt-1 text-sm text-texto-sec">{DESCRICAO_PERFIL[p]}</p></Cartao>
        ))}
      </div>
      <Cartao className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-fundo text-left text-texto-sec">
            <tr><th className="p-3">Ação</th>{PERFIS.map((p) => <th key={p} className="p-3">{NOME_PERFIL[p]}</th>)}</tr>
          </thead>
          <tbody>
            {TABELA_ACESSO.map((l) => (
              <tr key={l.acao} className="border-t border-borda">
                <td className="p-3 font-medium">{l.acao}</td>
                {PERFIS.map((p) => <td key={p} className={`p-3 ${l[p] === 'Não' ? 'text-texto-sec' : ''}`}>{l[p]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Cartao>
      <AcessoModulos />
    </div>
  );
}
