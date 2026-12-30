import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { temModulo, type ModuloId } from '@/domain/modulos';
import { NAVEGACAO } from './navegacao';

/** Itens do menu que a pessoa pode usar (o mesmo filtro vale para o menu e para a tela Início). */
export function useNavegacao() {
  const { eu, empresa } = useEu();
  // Consultoria: a S.I. sempre vê; o cliente, só enquanto tiver uma consultoria com acesso aprovado.
  const { dados: vinculos } = useTabela('consultoria_clientes');
  const temConsultoria = !!empresa?.consultoria || vinculos.some((c) => c.cliente_empresa_id === empresa?.id && c.vinculo_status === 'ativo');
  // Acesso por módulo (Configurações › Níveis e módulos): restrito = só o Administrador e as pessoas escolhidas.
  const { dados: restricoes, carregando } = useTabela('modulos_restritos');
  // RH: quem o Administrador marcou como RH sempre entra; os demais seguem a restrição e o perfil (gestor vê a equipe).
  const { dados: rhConfig } = useTabela('rh_config');
  const souRh = rhConfig.some((c) => c.usuarios_rh.includes(eu.id));
  const libera = (m: ModuloId) => temModulo(restricoes, eu, m) || (m === 'rh' && souRh);
  const itens = NAVEGACAO.filter((i) => (!i.soAdmin || eu.perfil === 'admin') && (!i.consultoria || temConsultoria)
    && (!i.modulo || libera(i.modulo))
    && (!i.rh || souRh || eu.perfil === 'admin' || eu.perfil === 'gestor')
    && (!i.financas || eu.perfil === 'admin' || eu.perfil === 'gestor' || (!!empresa?.consultoria && eu.perfil !== 'leitor')));
  return { itens, libera, carregando };
}
