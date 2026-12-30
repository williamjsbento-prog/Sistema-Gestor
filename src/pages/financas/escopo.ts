import { useMemo } from 'react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';

/** De quem são os números que a tela mostra. cliente_id nulo = a própria empresa. */
export interface Escopo { chave: string; rotulo: string; cliente_id: string | null; editavel: boolean; detalhe: string }

/** Escopos que a pessoa pode abrir: a própria empresa (Administrador e Gestor), os clientes da carteira
 *  (S.I.: Administrador, consultor e apoio) e, no cliente, a análise feita pela consultoria (só leitura). */
export function useEscopos() {
  const { eu, empresa } = useEu();
  const { dados: clientes, carregando } = useTabela('consultoria_clientes');
  const escopos = useMemo(() => {
    const l: Escopo[] = [];
    const gestao = eu.perfil === 'admin' || eu.perfil === 'gestor';
    if (gestao) l.push({ chave: 'proprio', rotulo: empresa.nome, cliente_id: null, editavel: true, detalhe: 'Finanças da própria empresa' });
    if (empresa.consultoria) {
      for (const c of clientes.filter((x) => x.empresa_id === empresa.id && x.status !== 'encerrado'
        && eu.perfil !== 'leitor' && (eu.perfil === 'admin' || x.consultor_id === eu.id || x.apoio_id === eu.id))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
        l.push({ chave: c.id, rotulo: c.nome, cliente_id: c.id, editavel: true, detalhe: 'Cliente da carteira' });
    } else if (gestao) {
      for (const c of clientes.filter((x) => x.cliente_empresa_id === empresa.id && x.vinculo_status === 'ativo'))
        l.push({ chave: c.id, rotulo: `Análise da ${c.consultora_nome ?? 'consultoria'}`, cliente_id: c.id, editavel: false, detalhe: 'Feita pela consultoria (só leitura)' });
    }
    return l;
  }, [clientes, empresa, eu]);
  return { escopos, carregando };
}
