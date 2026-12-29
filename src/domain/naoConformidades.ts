import type { GravidadeNc, NaoConformidade, OrigemNc, StatusNc } from '@/types/db';

export const ORIGEM_NC: Record<OrigemNc, string> = {
  processo: 'Processo', produto: 'Produto/serviço', cliente: 'Reclamação de cliente', fornecedor: 'Fornecedor',
  auditoria: 'Auditoria', seguranca: 'Segurança', ambiental: 'Meio ambiente', outro: 'Outro',
};
export const GRAVIDADE_NC: Record<GravidadeNc, { rotulo: string; cor: string; prazoDias: number }> = {
  baixa: { rotulo: 'Baixa', cor: '#2F9E44', prazoDias: 30 },
  media: { rotulo: 'Média', cor: '#F59F00', prazoDias: 15 },
  alta: { rotulo: 'Alta', cor: '#E03131', prazoDias: 7 },
};
export const STATUS_NC: Record<StatusNc, { rotulo: string; cor: string }> = {
  aberta: { rotulo: 'Aberta', cor: '#3B5BDB' },
  em_tratamento: { rotulo: 'Em tratamento', cor: '#7048E8' },
  verificacao: { rotulo: 'Verificar eficácia', cor: '#F59F00' },
  encerrada: { rotulo: 'Encerrada', cor: '#2F9E44' },
  cancelada: { rotulo: 'Cancelada', cor: '#868E96' },
};
/** Ordem do fluxo, para a barra de etapas. */
export const ETAPAS_NC: StatusNc[] = ['aberta', 'em_tratamento', 'verificacao', 'encerrada'];

export const codigoNc = (n: Pick<NaoConformidade, 'ano' | 'numero'>) => `NC-${n.ano}-${String(n.numero).padStart(3, '0')}`;

export const ncAtiva = (n: Pick<NaoConformidade, 'status'>) => n.status !== 'encerrada' && n.status !== 'cancelada';

/** Vencida: ainda ativa e com prazo antes de hoje. */
export const ncVencida = (n: Pick<NaoConformidade, 'status' | 'prazo'>, hoje: string) => ncAtiva(n) && !!n.prazo && n.prazo < hoje;

/** Prazo sugerido pela gravidade, contado da data de ocorrência. */
export function prazoSugerido(gravidade: GravidadeNc, data: string): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + GRAVIDADE_NC[gravidade].prazoDias);
  return d.toISOString().slice(0, 10);
}

/** Indicadores do painel de NCs. */
export function resumoNc(ncs: NaoConformidade[], hoje: string) {
  const ativas = ncs.filter(ncAtiva);
  const encerradas = ncs.filter((n) => n.status === 'encerrada');
  const dias = encerradas.filter((n) => n.encerrada_em)
    .map((n) => (Date.parse(n.encerrada_em!) - Date.parse(`${n.data_ocorrencia}T00:00:00Z`)) / 864e5);
  const comEficacia = encerradas.filter((n) => n.eficaz != null);
  return {
    abertas: ativas.length,
    vencidas: ativas.filter((n) => ncVencida(n, hoje)).length,
    altas: ativas.filter((n) => n.gravidade === 'alta').length,
    tempoMedio: dias.length ? Math.round(dias.reduce((a, b) => a + b, 0) / dias.length) : null,
    eficacia: comEficacia.length ? Math.round((100 * comEficacia.filter((n) => n.eficaz).length) / comEficacia.length) : null,
    custo: ncs.reduce((a, n) => a + (n.custo ?? 0), 0),
  };
}
