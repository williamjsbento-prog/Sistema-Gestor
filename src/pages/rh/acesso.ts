import { useMemo } from 'react';
import { useEu } from '@/auth/AuthProvider';
import { useTabela } from '@/hooks/useTabela';
import { temModulo } from '@/domain/modulos';

/** Nível de acesso no RH (o banco confere o mesmo nas funções rh_*). */
export function useRh() {
  const { eu } = useEu();
  const { dados: config, carregando: c1 } = useTabela('rh_config');
  const { dados: restricoes, carregando: c2 } = useTabela('modulos_restritos');
  const { dados: colaboradores, carregando: c3 } = useTabela('rh_colaboradores');
  return useMemo(() => {
    const ehRh = eu.perfil === 'admin' || config.some((c) => c.usuarios_rh.includes(eu.id));
    const meu = colaboradores.find((c) => c.usuario_id === eu.id) ?? null;
    const modulo = temModulo(restricoes, eu, 'rh');
    const gestor = !ehRh && modulo && eu.perfil === 'gestor';
    return {
      carregando: c1 || c2 || c3, config: config[0] ?? null, colaboradores, meu,
      ehRh, gestor, acesso: ehRh || gestor,
      nivel: ehRh ? (eu.perfil === 'admin' ? 'Administrador' : 'RH') : gestor ? 'Gestor (sua equipe)' : 'Colaborador',
    };
  }, [eu, config, restricoes, colaboradores, c1, c2, c3]);
}
