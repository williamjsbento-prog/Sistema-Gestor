import { useEffect } from 'react';

/** Tempo sem uso até a sessão ser encerrada (equivalente ao Session Timeout do Salesforce). */
export const MINUTOS_INATIVIDADE = 60;
const CHAVE = 'gestor:ultima-atividade';
const EVENTOS = ['mousedown', 'keydown', 'touchstart', 'scroll', 'visibilitychange'] as const;

/**
 * Chama `aoExpirar` depois de MINUTOS_INATIVIDADE sem atividade. A atividade é compartilhada
 * entre abas (localStorage), para não deslogar quem está usando o app em outra aba.
 */
export function useInatividade(aoExpirar: () => void, minutos = MINUTOS_INATIVIDADE) {
  useEffect(() => {
    const limite = minutos * 60_000;
    let ultimaGravacao = 0;
    const marcar = () => {
      const agora = Date.now();
      if (agora - ultimaGravacao > 15_000) { localStorage.setItem(CHAVE, String(agora)); ultimaGravacao = agora; }
    };
    marcar();
    EVENTOS.forEach((e) => window.addEventListener(e, marcar, { passive: true }));
    const relogio = setInterval(() => {
      const ultima = Number(localStorage.getItem(CHAVE) ?? Date.now());
      if (Date.now() - ultima > limite) aoExpirar();
    }, 30_000);
    return () => { EVENTOS.forEach((e) => window.removeEventListener(e, marcar)); clearInterval(relogio); };
  }, [aoExpirar, minutos]);
}

/** Dados de interface ligados à sessão que não devem ficar para o próximo usuário do computador. */
export function limparDadosDaSessao() {
  for (const k of Object.keys(localStorage)) {
    if (k === CHAVE || k.startsWith('gestor:assistente') || k.startsWith('meu-espaco:')) localStorage.removeItem(k);
  }
}
