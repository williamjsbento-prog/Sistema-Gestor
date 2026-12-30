import type { Escolaridade, RhColaborador, RhFeedback, RhLembrete, RhSalario } from '@/types/db';

export const NOME_SITUACAO: Record<RhColaborador['situacao'], string> = { ativo: 'Ativo', ferias: 'Em férias', afastado: 'Afastado', desligado: 'Desligado' };
export const NOME_CONTRATO: Record<RhColaborador['tipo_contrato'], string> = {
  clt: 'CLT', pj: 'PJ', estagio: 'Estágio', temporario: 'Temporário', autonomo: 'Autônomo', socio: 'Sócio', outro: 'Outro',
};
export const NOME_ESCOLARIDADE: Record<Escolaridade, string> = {
  fundamental_incompleto: 'Fundamental incompleto', fundamental: 'Fundamental', medio_incompleto: 'Médio incompleto', medio: 'Médio',
  tecnico: 'Técnico', superior_incompleto: 'Superior incompleto', superior: 'Superior', pos: 'Pós-graduação', mestrado: 'Mestrado', doutorado: 'Doutorado',
};
export const ORDEM_ESCOLARIDADE = Object.keys(NOME_ESCOLARIDADE) as Escolaridade[];
export const NOME_MOTIVO_DESLIG: Record<NonNullable<RhColaborador['motivo_desligamento']>, string> = {
  pedido: 'Pedido de demissão', dispensa_sem_justa: 'Dispensa sem justa causa', dispensa_justa: 'Dispensa por justa causa',
  fim_contrato: 'Fim de contrato', acordo: 'Acordo', aposentadoria: 'Aposentadoria', outro: 'Outro',
};
export const NOME_MOTIVO_SALARIO: Record<RhSalario['motivo'], string> = {
  admissao: 'Admissão', promocao: 'Promoção', merito: 'Mérito', dissidio: 'Dissídio', ajuste: 'Ajuste', enquadramento: 'Enquadramento', outro: 'Outro',
};
export const NOME_TIPO_FEEDBACK: Record<RhFeedback['tipo'], string> = {
  reconhecimento: 'Reconhecimento', construtivo: 'Construtivo', alinhamento: 'Alinhamento', advertencia: 'Advertência',
};
export const COR_TIPO_FEEDBACK: Record<RhFeedback['tipo'], string> = {
  reconhecimento: 'bg-green-100 text-green-800', construtivo: 'bg-blue-100 text-blue-800', alinhamento: 'bg-gray-100 text-gray-700', advertencia: 'bg-red-100 text-red-800',
};
export const NOME_TIPO_LEMBRETE: Record<RhLembrete['tipo'], string> = {
  ferias: 'Férias', exame: 'Exame (ASO)', documento: 'Documento', experiencia: 'Experiência', reuniao: 'Reunião', treinamento: 'Treinamento', outro: 'Outro',
};
export const NOME_FORMACAO: Record<string, string> = { graduacao: 'Graduação', pos: 'Pós-graduação', tecnico: 'Técnico', curso: 'Curso livre', certificacao: 'Certificação', idioma: 'Idioma' };

const dia = (iso: string) => new Date(`${iso}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const somarDias = (data: string, n: number) => { const d = dia(data); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

/** Meses completos entre duas datas. */
export function mesesEntre(de: string, ate: string) {
  const a = dia(de), b = dia(ate);
  let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) m--;
  return Math.max(0, m);
}
/** "2 anos e 3 meses", "5 meses", "menos de 1 mês". */
export function tempoDeCasa(admissao: string | null, ate: string) {
  if (!admissao) return '—';
  const m = mesesEntre(admissao, ate), a = Math.floor(m / 12), r = m % 12;
  if (!m) return 'menos de 1 mês';
  const pa = a ? `${a} ano${a > 1 ? 's' : ''}` : '', pm = r ? `${r} ${r > 1 ? 'meses' : 'mês'}` : '';
  return [pa, pm].filter(Boolean).join(' e ');
}
export const idade = (nascimento: string | null, hoje: string) => (nascimento ? Math.floor(mesesEntre(nascimento, hoje) / 12) : null);

/** Salário vigente na data: o último com vigência até ela. */
export function salarioAtual(salarios: Pick<RhSalario, 'colaborador_id' | 'vigencia' | 'valor'>[], colaboradorId: string, hoje: string) {
  return salarios.filter((s) => s.colaborador_id === colaboradorId && s.vigencia <= hoje).sort((a, b) => b.vigencia.localeCompare(a.vigencia))[0] ?? null;
}
/** Histórico com o % de cada reajuste sobre o anterior. */
export function historicoSalarial<S extends Pick<RhSalario, 'colaborador_id' | 'vigencia' | 'valor'>>(salarios: S[], colaboradorId: string) {
  const l = salarios.filter((s) => s.colaborador_id === colaboradorId).sort((a, b) => a.vigencia.localeCompare(b.vigencia));
  return l.map((s, i) => ({ ...s, variacao: i ? Math.round(((Number(s.valor) / Number(l[i - 1].valor)) - 1) * 1000) / 10 : null })).reverse();
}

export interface Evento { data: string; tipo: 'aniversario' | 'empresa' | 'experiencia' | RhLembrete['tipo']; titulo: string; colaborador_id: string | null; lembrete?: RhLembrete }
/** Calendário do período: aniversários, tempo de empresa, fim da experiência (CLT: 45 e 90 dias) e lembretes cadastrados. */
export function eventos(colabs: Pick<RhColaborador, 'id' | 'nome' | 'nascimento' | 'admissao' | 'situacao' | 'tipo_contrato'>[], lembretes: RhLembrete[], de: string, ate: string): Evento[] {
  const out: Evento[] = [];
  const anoDe = Number(de.slice(0, 4)), anoAte = Number(ate.slice(0, 4));
  const naFaixa = (d: string) => d >= de && d <= ate;
  for (const c of colabs.filter((x) => x.situacao !== 'desligado')) {
    for (let a = anoDe; a <= anoAte; a++) {
      if (c.nascimento) {
        let d = `${a}${c.nascimento.slice(4)}`; if (d.endsWith('02-29') && !bissexto(a)) d = `${a}-02-28`;
        if (naFaixa(d)) out.push({ data: d, tipo: 'aniversario', titulo: `Aniversário de ${c.nome}`, colaborador_id: c.id });
      }
      if (c.admissao && a > Number(c.admissao.slice(0, 4))) {
        let d = `${a}${c.admissao.slice(4)}`; if (d.endsWith('02-29') && !bissexto(a)) d = `${a}-02-28`;
        const n = a - Number(c.admissao.slice(0, 4));
        if (naFaixa(d)) out.push({ data: d, tipo: 'empresa', titulo: `${c.nome}: ${n} ano${n > 1 ? 's' : ''} de empresa`, colaborador_id: c.id });
      }
    }
    if (c.admissao && c.tipo_contrato === 'clt') {
      for (const n of [44, 89]) { // contrato de experiência: 45 + 45 dias (o 1º dia conta)
        const d = somarDias(c.admissao, n);
        if (naFaixa(d)) out.push({ data: d, tipo: 'experiencia', titulo: `${c.nome}: fim da experiência (${n + 1} dias)`, colaborador_id: c.id });
      }
    }
  }
  for (const l of lembretes) if (naFaixa(l.data)) out.push({ data: l.data, tipo: l.tipo, titulo: l.titulo, colaborador_id: l.colaborador_id, lembrete: l });
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
}
const bissexto = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

/** Perfil escolar da equipe ativa: quantos por nível e quantos com superior ou mais. */
export function perfilEscolar(colabs: Pick<RhColaborador, 'situacao' | 'escolaridade' | 'formacoes'>[]) {
  const ativos = colabs.filter((c) => c.situacao !== 'desligado');
  const porNivel = ORDEM_ESCOLARIDADE.map((e) => ({ nivel: e, nome: NOME_ESCOLARIDADE[e], qtd: ativos.filter((c) => c.escolaridade === e).length }));
  const superior = ativos.filter((c) => c.escolaridade && ORDEM_ESCOLARIDADE.indexOf(c.escolaridade) >= ORDEM_ESCOLARIDADE.indexOf('superior')).length;
  return {
    total: ativos.length, semInformacao: ativos.filter((c) => !c.escolaridade).length, porNivel,
    pctSuperior: ativos.length ? Math.round((superior / ativos.length) * 100) : 0,
    certificacoes: ativos.reduce((s, c) => s + (c.formacoes ?? []).length, 0),
  };
}

export interface NoPessoa<C> { c: C; filhos: NoPessoa<C>[] }
/** Organograma por gestor: quem não tem gestor (ou cujo gestor não está na lista) vira raiz. */
export function arvorePorGestor<C extends Pick<RhColaborador, 'id' | 'gestor_id' | 'nome'>>(colabs: C[]): NoPessoa<C>[] {
  const ids = new Set(colabs.map((c) => c.id));
  const filhosDe = (id: string | null): NoPessoa<C>[] => colabs
    .filter((c) => (id ? c.gestor_id === id : !c.gestor_id || !ids.has(c.gestor_id)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map((c) => ({ c, filhos: filhosDe(c.id) }));
  return filhosDe(null);
}
