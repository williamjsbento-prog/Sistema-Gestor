import { acoesValidas, statusPrazoAcao } from './calc';
import type { Acao } from '@/types/db';

type AcaoMes = Pick<Acao, 'status' | 'fim' | 'conclusao' | 'pct_conclusao' | 'inicio'>;

/** Os últimos `n` meses terminando no mês de `hoje`, como "AAAA-MM". */
export function ultimosMeses(hoje: string, n = 6): string[] {
  const ano = Number(hoje.slice(0, 4)), mes = Number(hoje.slice(5, 7)) - 1;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(ano, mes - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

/**
 * Por mês: ações concluídas (pela data de conclusão) e ações que venceram no mês
 * sem estar concluídas até o prazo.
 */
export function entregasPorMes(acoes: AcaoMes[], hoje: string, n = 6) {
  const meses = ultimosMeses(hoje, n);
  const v = acoesValidas(acoes);
  return meses.map((m) => ({
    mes: m,
    concluidas: v.filter((a) => a.conclusao?.startsWith(m)).length,
    atrasadas: v.filter((a) => a.fim?.startsWith(m) && a.fim < hoje && (!a.conclusao || a.conclusao > a.fim)).length,
  }));
}

/** Saudação pela hora do dia. */
export const saudacao = (h: number) => (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite');

/** Ações em atraso, da mais atrasada para a menos. */
export function acoesEmAtraso<T extends AcaoMes>(acoes: T[], hoje: string): T[] {
  return acoesValidas(acoes).filter((a) => !!a.fim && statusPrazoAcao(a, hoje) === 'Fora Previsto')
    .sort((a, b) => (a.fim ?? '').localeCompare(b.fim ?? ''));
}
