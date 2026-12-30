/**
 * Modo demonstração: mesmas funções do supabaseStore, guardando tudo no localStorage
 * com login simulado. Isola os dados por empresa e o Meu espaço por usuário (como a RLS),
 * mas as permissões de perfil ficam só na interface. Use apenas para testar o produto.
 */
import type { Store, SessaoAuth } from './types';
import { avisarMudanca } from './eventos';
import type { Tabela, Tabelas, Usuario } from '@/types/db';
import { PESOS_PADRAO, hojeISO } from '@/domain/calc';
import { CATEGORIAS_PADRAO, PERSPECTIVAS_PADRAO } from '@/domain/padroes';
import { codigoDe, loginDe, RE_CODIGO, RE_LOGIN } from '@/lib/identificadores';
import { RE_CODIGO_DOC } from '@/domain/documentos';
import { podeEditarDocumento } from '@/domain/permissions';
import { setorEDescendentes } from '@/domain/setores';

type Banco = { [K in Tabela]?: Tabelas[K][] };
/** Senha nunca em texto puro, nem no modo demonstração: PBKDF2-SHA256 com sal aleatório. */
type Conta = { userId: string; email: string; sal: string; hash: string; senha?: string };

const ITERACOES = 210_000; // recomendação OWASP para PBKDF2-SHA256
const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function hashSenha(senha: string, sal: string): Promise<string> {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(sal), (c) => c.charCodeAt(0)), iterations: ITERACOES }, chave, 256);
  return b64(bits);
}
async function novaCredencial(senha: string) {
  const sal = b64(crypto.getRandomValues(new Uint8Array(16)));
  return { sal, hash: await hashSenha(senha, sal) };
}
/** Comparação em tempo constante (não revela por timing quantos caracteres batem). */
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const K_BANCO = 'gestor:banco', K_CONTAS = 'gestor:contas', K_SESSAO = 'gestor:sessao';

const PESSOAIS: Tabela[] = ['fin_categorias', 'fin_lancamentos', 'fin_metas', 'notas',
  'carreira', 'carreira_marcos', 'carreira_competencias', 'carreira_metas'];
const SEM_ID: Tabela[] = ['identidade', 'matriz', 'carreira', 'iniciativa_kpis', 'iniciativa_objetivos'];

const DEFAULTS: { [K in Tabela]?: () => Partial<Tabelas[K]> } = {
  empresas: () => ({ plano: 'essencial', logo_url: null, pesos_matriz: PESOS_PADRAO, criado_em: new Date().toISOString() }),
  usuarios: () => ({ perfil: 'membro', ativo: true, cargo: null, foto_url: null, setor_id: null, assistente_concluido: false }),
  convites: () => ({ aceito_em: null, expira_em: new Date(Date.now() + 7 * 864e5).toISOString() }),
  kpis: () => ({ referencia: 'Maior Melhor', tipo: 'Resultado', unidade: '%', periodicidade: 'Mensal', tolerancia_amarelo: 10 }),
  iniciativas: () => ({ prioridade: 'Média', report_gestao: false, status_manual: null, atualizado_em: new Date().toISOString(),
    inicio: null, fim: null, resultado_esperado: null, arquivado: false }),
  acoes: () => ({ pct_conclusao: 0, status: 'Não Iniciado', ordem: 0, pai_id: null, duracao_dias: null, marco: false }),
  acao_dependencias: () => ({ tipo: 'TI', defasagem_dias: 0 }),
  projeto_entregas: () => ({ status: 'prevista', ordem: 0, data_prevista: null, data_entrega: null, responsavel_id: null, evidencia: null }),
  projeto_itens: () => ({ quebrada: false, ordem: 0 }),
  projeto_riscos: () => ({ probabilidade: 'media', impacto: 'medio', resposta: 'mitigar', acao: null, responsavel_id: null, status: 'aberto' }),
  projeto_custos: () => ({ categoria: 'Outros', data: new Date().toISOString().slice(0, 10) }),
  kaizen_pastas: () => ({ descricao: null, cor: '#3B5BDB', setor_id: null, criado_em: new Date().toISOString() }),
  ferramentas: () => ({ pasta_id: null, sessao_aberta: false, descricao: null, dados: {}, setor_id: null, responsavel_id: null, kpi_id: null, iniciativa_id: null, criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() }),
  kpi_analises: () => ({ status: 'Não Iniciado' }),
  nao_conformidades: () => ({ data_ocorrencia: hojeISO(), local: null, setor_id: null, origem: 'processo', gravidade: 'media', acao_imediata: null,
    foto_caminho: null, foto_nome: null, custo: null, responsavel_id: null, prazo: null, causa: null, ferramenta_id: null, iniciativa_id: null,
    eficaz: null, verificacao: null, motivo_cancelamento: null, encerrada_por: null, encerrada_em: null,
    criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() }),
  setores: () => ({ pai_id: null, cor: '#3B5BDB' }),
  consultoria_clientes: () => ({ cnpj: null, segmento: null, colaboradores: null, contato_nome: null, contato_email: null, contato_telefone: null,
    consultor_id: null, apoio_id: null, status: 'ativo', inicio: null, criado_em: new Date().toISOString(), vinculo_status: 'sem', vinculo_codigo: null,
    vinculo_expira: null, cliente_empresa_id: null, vinculo_aprovado_em: null, vinculo_aprovado_por: null, vinculo_revogado_em: null,
    consultora_nome: null, consultor_nome: null, apoio_nome: null }),
  consultoria_diagnosticos: () => ({ tipo: 'inicial', data: hojeISO(), status: 'em_andamento', pesos: {}, swot: {}, canvas_dor: {}, dor_principal: null, sucesso_6m: null,
    ja_tentaram: null, dispostos_mudar: null, criado_em: new Date().toISOString() }),
  consultoria_respostas: () => ({ evidencia: null }),
  consultoria_achados: () => ({ diagnostico_id: null, area: null, situacao: null, evidencia: null, impacto: null, recomendacao: null, prioridade: 'media',
    status: 'aberto', cliente_iniciativa_id: null, cliente_plano_codigo: null, criado_em: new Date().toISOString() }),
  consultoria_expectativas: () => ({ resposta: null, como_medir: null, resultado: null, situacao: 'pendente', cliente_kpi_id: null, cliente_kpi_nome: null, ordem: 0 }),
  consultoria_notas: () => ({ criado_em: new Date().toISOString() }),
  financeiro_categorias: () => ({ cliente_id: null, criado_em: new Date().toISOString() }),
  financeiro_importacoes: () => ({ cliente_id: null, total: 0, inseridos: 0, atualizados: 0, rejeitados: 0, erros: [], criado_em: new Date().toISOString() }),
  financeiro_lancamentos: () => ({ cliente_id: null, status: 'aberto', competencia: null, vencimento: null, pagamento: null, categoria_id: null,
    categoria_origem: null, pessoa: null, documento: null, importacao_id: null, criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() }),
  financeiro_depara: () => ({ cliente_id: null }),
  financeiro_modelos: () => ({ cliente_id: null, criado_em: new Date().toISOString() }),
  rh_config: () => ({ usuarios_rh: [] }),
  rh_cargos: () => ({ setor_id: null, descricao: null, faixa_min: null, faixa_max: null, criado_em: new Date().toISOString() }),
  rh_colaboradores: () => ({ email: null, telefone: null, nascimento: null, admissao: null, desligamento: null, motivo_desligamento: null, tipo_contrato: 'clt',
    situacao: 'ativo', cargo_id: null, setor_id: null, gestor_id: null, usuario_id: null, escolaridade: null, formacoes: [], observacoes: null,
    criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() }),
  rh_salarios: () => ({ motivo: 'ajuste', observacao: null, criado_em: new Date().toISOString() }),
  rh_feedbacks: () => ({ combinados: null, visivel_colaborador: false, criado_em: new Date().toISOString() }),
  rh_lembretes: () => ({ colaborador_id: null, tipo: 'outro', concluido: false, criado_em: new Date().toISOString() }),
  modulos_restritos: () => ({ usuarios: [], atualizado_em: new Date().toISOString() }),
  financeiro_orcamentos: () => ({ cliente_id: null, status: 'rascunho', limite_pct: 10, observacao: null, aprovado_em: null, criado_em: new Date().toISOString() }),
  financeiro_orcamento_valores: () => ({ cliente_id: null, valores: Array(12).fill(0), atualizado_em: new Date().toISOString() }),
  documentos: () => ({ status: 'rascunho', versao_vigente_id: null, setor_id: null, responsavel_id: null, periodicidade_meses: 12,
    proxima_revisao: null, leitura_obrigatoria: false, publico_setores: [], palavras_chave: null, validade: null, criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() }),
  documento_versoes: () => ({ status: 'rascunho', rodada: 0, conteudo: '', resumo_alteracao: null, arquivo_caminho: null, arquivo_nome: null,
    criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString(), enviado_em: null, publicado_em: null }),
  documento_leituras: () => ({ lido_em: new Date().toISOString() }),
  fin_lancamentos: () => ({ pago: false, recorrente_mensal: false, origem_id: null, data: hojeISO() }),
  fin_metas: () => ({ valor_guardado: 0, cor: '#7048E8' }),
  notas: () => ({ titulo: '', texto: '', cor: 'amarelo', fixada: false, checklist: [], etiqueta: null, iniciativa_id: null, atualizado_em: new Date().toISOString() }),
  carreira_marcos: () => ({ concluido: false, ordem: 0 }),
  carreira_metas: () => ({ status: 'A fazer', tipo: 'curso' }),
};

const ler = <T,>(k: string, padrao: T): T => JSON.parse(localStorage.getItem(k) ?? 'null') ?? padrao;
const gravar = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const casa = (linha: object, filtro: object) =>
  Object.entries(filtro).every(([k, v]) => (linha as Record<string, unknown>)[k] === v);

export function criarLocalStore(): Store {
  const ouvintesSessao = new Set<(s: SessaoAuth | null) => void>();
  const banco = (): Banco => ler<Banco>(K_BANCO, {});
  const salvar = (b: Banco) => gravar(K_BANCO, b);
  const sessaoAtual = (): SessaoAuth | null => ler<SessaoAuth | null>(K_SESSAO, null);
  const eu = (): Usuario | undefined => {
    const s = sessaoAtual();
    return s ? (banco().usuarios ?? []).find((u) => u.id === s.userId) : undefined;
  };
  /** Mesmas regras do banco: código da empresa e login únicos (login: dentro da empresa). */
  const codigoLivre = (b: Banco, base: string) => {
    let c = codigoDe(base) || 'empresa'; if (c.length < 3) c += '-co';
    const raiz = c; let n = 1;
    while ((b.empresas ?? []).some((e) => e.codigo === c)) c = `${raiz}-${++n}`;
    return c;
  };
  const loginLivre = (b: Banco, empresaId: string, base: string) => {
    let c = loginDe(base); if (c.length < 2) c = 'usuario';
    const raiz = c; let n = 1;
    while ((b.usuarios ?? []).some((u) => u.empresa_id === empresaId && u.login === c)) c = `${raiz}${++n}`;
    return c;
  };
  /** Dados de antes do login por empresa ganham código e login. */
  const migrar = (b: Banco) => {
    for (const e of b.empresas ?? []) if (!e.codigo) e.codigo = codigoLivre(b, e.nome);
    for (const u of b.usuarios ?? []) if (!u.login) u.login = loginLivre(b, u.empresa_id, u.email || u.nome);
  };
  const avisarSessao = () => ouvintesSessao.forEach((cb) => cb(sessaoAtual()));

  /** "RLS" do modo local: isola empresa e Meu espaço. */
  const visivel = (t: Tabela, l: Record<string, unknown>): boolean => {
    const u = eu();
    if (!u) return false;
    if (PESSOAIS.includes(t)) return l.usuario_id === u.id;
    if (t === 'empresas') return l.id === u.empresa_id;
    if (t.startsWith('financeiro_')) return finPodeLer(l.empresa_id as string, (l.cliente_id as string | null) ?? null);
    if (t.startsWith('rh_')) return l.empresa_id === u.empresa_id && rhLer(t, l);
    if (l.empresa_id === u.empresa_id) return true;
    // Consultoria: a empresa cliente lê o que é dela enquanto o vínculo estiver ativo (nunca as anotações internas).
    if (t.startsWith('consultoria_') && t !== 'consultoria_notas') {
      const b = banco();
      const clienteId = t === 'consultoria_clientes' ? l.id
        : t === 'consultoria_respostas' ? (b.consultoria_diagnosticos ?? []).find((d) => d.id === l.diagnostico_id)?.cliente_id : l.cliente_id;
      return (b.consultoria_clientes ?? []).some((c) => c.id === clienteId && c.vinculo_status === 'ativo' && c.cliente_empresa_id === u.empresa_id);
    }
    return false;
  };
  /** Gravar: só o que é da própria empresa (o cliente só lê a Consultoria). */
  const podeMudar = (t: Tabela, l: Record<string, unknown>) => t.startsWith('rh_') ? l.empresa_id === eu()?.empresa_id && rhMudar(t, l)
    : t === 'modulos_restritos' ? l.empresa_id === eu()?.empresa_id && eu()?.perfil === 'admin'
    : t.startsWith('financeiro_')
    ? finPodeEditar(l.empresa_id as string, (l.cliente_id as string | null) ?? null)
    : visivel(t, l) && (!t.startsWith('consultoria_') || l.empresa_id === eu()?.empresa_id);
  /** Como pode_editar_consultoria (0017): Administrador, consultor ou apoio do cliente, na S.I. */
  const editaCliente = (clienteId: string) => {
    const u = eu(); const b = banco();
    const c = (b.consultoria_clientes ?? []).find((x) => x.id === clienteId);
    const emp = (b.empresas ?? []).find((e) => e.id === u?.empresa_id);
    return !!u && !!c && !!emp?.consultoria && c.empresa_id === u.empresa_id && u.perfil !== 'leitor'
      && (u.perfil === 'admin' || c.consultor_id === u.id || c.apoio_id === u.id);
  };
  /** Como trg_rh_ciclo (0022): o gestor não pode estar abaixo da própria pessoa. */
  function cicloGestor(b: Banco, id: string, gestor: string) {
    const porId = new Map((b.rh_colaboradores ?? []).map((c) => [c.id, c.gestor_id]));
    let atual: string | null | undefined = gestor; const vistos = new Set<string>();
    while (atual && !vistos.has(atual)) { if (atual === id) return true; vistos.add(atual); atual = porId.get(atual); }
    return false;
  }
  /** Como o gatilho trg_orcamento_valores (0020): mesmo cliente, orçamento aberto e valores válidos. */
  function checarOrcamento(b: Banco, v: Tabelas['financeiro_orcamento_valores']) {
    const o = (b.financeiro_orcamentos ?? []).find((x) => x.id === v.orcamento_id);
    if (!o || o.cliente_id !== v.cliente_id) throw new Error('REFERENCIA_INVALIDA');
    if (o.status === 'aprovado') throw new Error('Orçamento aprovado: reabra o orçamento para alterar os valores.');
    if (!Array.isArray(v.valores) || v.valores.length !== 12 || v.valores.some((x) => typeof x !== 'number' || !(x >= 0) || x >= 1e12)) throw new Error('VALOR_INVALIDO');
  }
  /** Como fin_pode_ler / fin_pode_editar (0019). */
  /** Como as funções rh_* (0022): Administrador/RH tudo; gestor a equipe (sem salários); colaborador o próprio. */
  function rhCtx() {
    const u = eu()!; const b = banco();
    const ehRh = u.perfil === 'admin' || (b.rh_config ?? []).some((c) => c.empresa_id === u.empresa_id && c.usuarios_rh.includes(u.id));
    const colabs = (b.rh_colaboradores ?? []).filter((c) => c.empresa_id === u.empresa_id);
    const meu = colabs.find((c) => c.usuario_id === u.id)?.id ?? null;
    const equipe = new Set<string>();
    if (meu && temModuloLocal('rh')) {
      let fila = [meu];
      while (fila.length) { const prox = colabs.filter((c) => c.gestor_id && fila.includes(c.gestor_id) && !equipe.has(c.id)).map((c) => c.id); prox.forEach((x) => equipe.add(x)); fila = prox; }
    }
    const acessoModulo = ehRh || (temModuloLocal('rh') && (u.perfil === 'admin' || u.perfil === 'gestor'));
    return { u, ehRh, meu, equipe, acessoModulo };
  }
  function rhLer(t: Tabela, l: Record<string, unknown>) {
    const c = rhCtx(); const colab = l.colaborador_id as string | null;
    switch (t) {
      case 'rh_config': return true;
      case 'rh_cargos': return c.acessoModulo || !!c.meu;
      case 'rh_colaboradores': return c.ehRh || l.id === c.meu || c.equipe.has(l.id as string);
      case 'rh_salarios': return c.ehRh || colab === c.meu;
      case 'rh_feedbacks': return c.ehRh || (!!colab && c.equipe.has(colab)) || (colab === c.meu && l.visivel_colaborador === true);
      case 'rh_lembretes': return c.ehRh || l.criado_por === c.u.id || (!!colab && c.equipe.has(colab));
      default: return false;
    }
  }
  function rhMudar(t: Tabela, l: Record<string, unknown>) {
    const c = rhCtx(); const colab = l.colaborador_id as string | null;
    if (t === 'rh_config') return c.u.perfil === 'admin';
    if (t === 'rh_feedbacks') return c.ehRh || (l.autor_id === c.u.id && !!colab && c.equipe.has(colab));
    if (t === 'rh_lembretes') return c.ehRh || (l.criado_por === c.u.id && c.acessoModulo && (!colab || c.equipe.has(colab)));
    return c.ehRh;
  }
  /** Como tem_modulo (0021). */
  function temModuloLocal(modulo: string) {
    const u = eu(); if (!u) return false;
    if (u.perfil === 'admin') return true;
    const r = (banco().modulos_restritos ?? []).find((x) => x.empresa_id === u.empresa_id && x.modulo === modulo);
    return !r || r.usuarios.includes(u.id);
  }
  function finPodeLer(empresa: string, cliente: string | null) {
    const u = eu(); if (!u || !temModuloLocal('financas')) return false;
    const gestao = u.perfil === 'admin' || u.perfil === 'gestor';
    if (!cliente) return empresa === u.empresa_id && gestao;
    if (empresa === u.empresa_id && editaCliente(cliente)) return true;
    return gestao && (banco().consultoria_clientes ?? []).some((c) => c.id === cliente && c.vinculo_status === 'ativo' && c.cliente_empresa_id === u.empresa_id);
  }
  function finPodeEditar(empresa: string, cliente: string | null) {
    const u = eu(); if (!u || empresa !== u.empresa_id || !temModuloLocal('financas')) return false;
    return cliente ? editaCliente(cliente) : u.perfil === 'admin' || u.perfil === 'gestor';
  }
  const nomesConsultoria = (b: Banco, c: Tabelas['consultoria_clientes']) => {
    c.consultora_nome = (b.empresas ?? []).find((e) => e.id === c.empresa_id)?.nome ?? null;
    c.consultor_nome = (b.usuarios ?? []).find((x) => x.id === c.consultor_id)?.nome ?? null;
    c.apoio_nome = (b.usuarios ?? []).find((x) => x.id === c.apoio_id)?.nome ?? null;
  };

  function inserirBruto<T extends Tabela>(b: Banco, t: T, linha: Partial<Tabelas[T]>): Tabelas[T] {
    const u = eu();
    const auto: Record<string, unknown> = {};
    if (!SEM_ID.includes(t)) auto.id = crypto.randomUUID();
    if (PESSOAIS.includes(t)) auto.usuario_id = u?.id;
    else if (t !== 'empresas') auto.empresa_id = u?.empresa_id;
    if (t === 'consultoria_notas') auto.autor_id = u?.id;
    if (t === 'consultoria_diagnosticos' || t === 'financeiro_orcamentos' || t === 'rh_salarios' || t === 'rh_lembretes') auto.criado_por = u?.id;
    if (t === 'rh_feedbacks') auto.autor_id = u?.id;
    const nova = { ...auto, ...(DEFAULTS[t]?.() ?? {}), ...linha } as Tabelas[T];
    if (t === 'financeiro_orcamento_valores') checarOrcamento(b, nova as Tabelas['financeiro_orcamento_valores']);
    if (t === 'acoes') aplicarConclusao(nova as Tabelas['acoes'], undefined);
    if (t === 'consultoria_clientes') nomesConsultoria(b, nova as Tabelas['consultoria_clientes']);
    (b[t] ??= [] as never as Banco[T]);
    (b[t] as Tabelas[T][]).push(nova);
    if (t === 'usuarios') {
      const nu = nova as Usuario;
      if (!nu.login) nu.login = loginLivre(b, nu.empresa_id, nu.email || nu.nome);
      criarCategorias(b, nu.id);
    }
    if (t === 'acoes') tocarIniciativa(b, (nova as Tabelas['acoes']).iniciativa_id);
    if (t === 'ferramentas') Object.assign(nova as object, { criado_por: u?.id ?? null, sessao_aberta: false });
    if (t === 'kaizen_pastas') (nova as Tabelas['kaizen_pastas']).criado_por = u?.id ?? null;
    if (t === 'nao_conformidades') { // como trg_nc_carimbo
      const n = nova as Tabelas['nao_conformidades'];
      n.ano = Number(n.data_ocorrencia.slice(0, 4)); n.status = 'aberta'; n.registrado_por = u?.id ?? null;
      n.numero = 1 + Math.max(0, ...(b.nao_conformidades ?? []).filter((x) => x !== n && x.empresa_id === n.empresa_id && x.ano === n.ano).map((x) => x.numero));
    }
    if (t === 'acao_dependencias') { // como trg_dependencias_validas
      const d = nova as Tabelas['acao_dependencias']; const acs = b.acoes ?? [];
      const ini = (id: string) => acs.find((x) => x.id === id)?.iniciativa_id;
      const desfaz = (m: string) => { (b.acao_dependencias as unknown[]).pop(); throw new Error(m); };
      if (!ini(d.acao_id) || ini(d.acao_id) !== ini(d.antecessora_id)) desfaz('A antecessora precisa ser do mesmo projeto.');
      const antes = (id: string, vistos = new Set<string>()): boolean => (b.acao_dependencias ?? []).some((x) => x !== d && x.acao_id === id
        && !vistos.has(x.antecessora_id) && (vistos.add(x.antecessora_id), x.antecessora_id === d.acao_id || antes(x.antecessora_id, vistos)));
      if (d.acao_id === d.antecessora_id || antes(d.antecessora_id)) desfaz('Essa ligação cria um ciclo entre as tarefas.');
    }
    if (t === 'documento_leituras') (nova as Tabelas['documento_leituras']).usuario_id = u?.id ?? '';
    if (t === 'documentos') {
      const d = nova as Tabelas['documentos'];
      if (!RE_CODIGO_DOC.test(d.codigo ?? '')) throw new Error('Código inválido: use letras, números, ponto, hífen ou barra.');
      d.codigo = d.codigo.toUpperCase(); d.criado_por = u?.id ?? null; d.status = 'rascunho';
      if ((b.documentos ?? []).some((x) => x !== d && x.empresa_id === d.empresa_id && x.codigo === d.codigo)) {
        (b.documentos as Tabelas['documentos'][]).pop();
        throw new Error('Já existe um documento com este código.');
      }
      inserirBruto(b, 'documento_versoes', { documento_id: d.id, numero: 0, criado_por: d.criado_por });
    }
    return nova;
  }

  function aplicarConclusao(nova: Tabelas['acoes'], velha?: Tabelas['acoes']) {
    if (nova.status === 'Concluído' && velha?.status !== 'Concluído') {
      nova.pct_conclusao = 100;
      nova.conclusao ??= hojeISO();
    } else if (nova.status !== 'Concluído' && velha?.status === 'Concluído') {
      nova.conclusao = null;
    }
  }
  function tocarIniciativa(b: Banco, id: string) {
    const i = (b.iniciativas ?? []).find((x) => x.id === id);
    if (i) i.atualizado_em = new Date().toISOString();
  }
  function criarCategorias(b: Banco, usuarioId: string) {
    b.fin_categorias ??= [];
    for (const c of CATEGORIAS_PADRAO) b.fin_categorias.push({ id: crypto.randomUUID(), usuario_id: usuarioId, ...c });
  }

  /** "on delete cascade" do modo local: subclassificações e versões de documentos. */
  function cascata(b: Banco) {
    for (let i = 0; i < 6; i++) {
      const ids = new Set((b.setores ?? []).map((x) => x.id));
      b.setores = (b.setores ?? []).filter((x) => !x.pai_id || ids.has(x.pai_id));
    }
    for (let i = 0; i < 7; i++) { // subtarefas e ligações somem com a tarefa (ON DELETE CASCADE)
      const ids = new Set((b.acoes ?? []).map((x) => x.id));
      b.acoes = (b.acoes ?? []).filter((x) => !x.pai_id || ids.has(x.pai_id));
    }
    const acs = new Set((b.acoes ?? []).map((x) => x.id));
    b.acao_dependencias = (b.acao_dependencias ?? []).filter((d) => acs.has(d.acao_id) && acs.has(d.antecessora_id));
    const pastas = new Set((b.kaizen_pastas ?? []).map((x) => x.id));
    for (const f of b.ferramentas ?? []) if (f.pasta_id && !pastas.has(f.pasta_id)) f.pasta_id = null;
    const docs = new Set((b.documentos ?? []).map((d) => d.id));
    b.documento_versoes = (b.documento_versoes ?? []).filter((v) => docs.has(v.documento_id));
    const vers = new Set(b.documento_versoes.map((v) => v.id));
    b.documento_aprovacoes = (b.documento_aprovacoes ?? []).filter((a) => vers.has(a.versao_id));
    b.documento_leituras = (b.documento_leituras ?? []).filter((a) => vers.has(a.versao_id));
    const clientes = new Set((b.consultoria_clientes ?? []).map((c) => c.id));
    b.consultoria_diagnosticos = (b.consultoria_diagnosticos ?? []).filter((d) => clientes.has(d.cliente_id));
    const diags = new Set(b.consultoria_diagnosticos.map((d) => d.id));
    b.consultoria_respostas = (b.consultoria_respostas ?? []).filter((r) => diags.has(r.diagnostico_id));
    b.consultoria_achados = (b.consultoria_achados ?? []).filter((a) => clientes.has(a.cliente_id));
    for (const a of b.consultoria_achados) if (a.diagnostico_id && !diags.has(a.diagnostico_id)) a.diagnostico_id = null;
    b.consultoria_expectativas = (b.consultoria_expectativas ?? []).filter((e) => clientes.has(e.cliente_id));
    b.consultoria_notas = (b.consultoria_notas ?? []).filter((n) => clientes.has(n.cliente_id));
    for (const t of ['financeiro_categorias', 'financeiro_importacoes', 'financeiro_lancamentos', 'financeiro_depara', 'financeiro_modelos', 'financeiro_orcamentos'] as const)
      (b[t] as { cliente_id: string | null }[]) = ((b[t] ?? []) as { cliente_id: string | null }[]).filter((l) => !l.cliente_id || clientes.has(l.cliente_id));
    const cats = new Set((b.financeiro_categorias ?? []).map((c) => c.id));
    const imps = new Set((b.financeiro_importacoes ?? []).map((c) => c.id));
    b.financeiro_depara = (b.financeiro_depara ?? []).filter((d) => cats.has(d.categoria_id));
    const colabs = new Set((b.rh_colaboradores ?? []).map((c) => c.id));
    for (const t of ['rh_salarios', 'rh_feedbacks'] as const) (b[t] as { colaborador_id: string }[]) = ((b[t] ?? []) as { colaborador_id: string }[]).filter((x) => colabs.has(x.colaborador_id));
    b.rh_lembretes = (b.rh_lembretes ?? []).filter((x) => !x.colaborador_id || colabs.has(x.colaborador_id));
    const cargos = new Set((b.rh_cargos ?? []).map((c) => c.id));
    for (const c of b.rh_colaboradores ?? []) {
      if (c.gestor_id && !colabs.has(c.gestor_id)) c.gestor_id = null;
      if (c.cargo_id && !cargos.has(c.cargo_id)) c.cargo_id = null;
    }
    const orcs = new Set((b.financeiro_orcamentos ?? []).map((o) => o.id));
    b.financeiro_orcamento_valores = (b.financeiro_orcamento_valores ?? []).filter((v) => orcs.has(v.orcamento_id) && cats.has(v.categoria_id));
    for (const l of b.financeiro_lancamentos ?? []) {
      if (l.categoria_id && !cats.has(l.categoria_id)) l.categoria_id = null;
      if (l.importacao_id && !imps.has(l.importacao_id)) l.importacao_id = null;
    }
  }

  /** Mesmo fluxo das funções consultoria_* do banco (0017), para o modo demonstração. */
  function fluxoConsultoria(b: Banco, fn: string, args: Record<string, unknown>): unknown {
    const u = eu(); if (!u) throw new Error('Faça login.');
    const emp = (b.empresas ?? []).find((e) => e.id === u.empresa_id);
    const clientes = (b.consultoria_clientes ??= []);
    const daSi = (c: Tabelas['consultoria_clientes']) => !!emp?.consultoria && c.empresa_id === u.empresa_id && u.perfil !== 'leitor'
      && (u.perfil === 'admin' || c.consultor_id === u.id || c.apoio_id === u.id);
    const ativoAqui = (id: string) => clientes.some((c) => c.id === id && c.vinculo_status === 'ativo' && c.cliente_empresa_id === u.empresa_id);
    const negar = () => { throw new Error('Você não tem permissão para isso.'); };
    const porCodigo = () => {
      if (u.perfil !== 'admin') throw new Error('Somente o Administrador pode aprovar o acesso.');
      const c = clientes.find((x) => x.vinculo_codigo === String(args.p_codigo ?? '').trim().toUpperCase() && x.vinculo_status === 'aguardando'
        && (x.vinculo_expira ?? '') > new Date().toISOString());
      if (!c) throw new Error('Código inválido ou vencido. Peça um novo código à consultoria.');
      return c;
    };
    if (fn === 'consultoria_gerar_codigo') {
      const c = clientes.find((x) => x.id === args.p_cliente); if (!c || !daSi(c)) negar();
      if (c!.vinculo_status === 'ativo') throw new Error('Este cliente já está vinculado.');
      const h = crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
      Object.assign(c!, { vinculo_status: 'aguardando', vinculo_codigo: `${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8)}`, vinculo_expira: new Date(Date.now() + 7 * 864e5).toISOString() });
      return c!.vinculo_codigo;
    }
    if (fn === 'consultoria_conferir_codigo') {
      const c = porCodigo();
      return { consultoria: c.consultora_nome, cliente: c.nome, consultor: c.consultor_nome, apoio: c.apoio_nome };
    }
    if (fn === 'consultoria_aceitar') {
      const c = porCodigo();
      if (c.empresa_id === u.empresa_id) throw new Error('Use o código no Gestor da empresa cliente.');
      Object.assign(c, { vinculo_status: 'ativo', cliente_empresa_id: u.empresa_id, vinculo_codigo: null, vinculo_expira: null,
        vinculo_aprovado_em: new Date().toISOString(), vinculo_aprovado_por: u.nome, vinculo_revogado_em: null });
      return c.id;
    }
    if (fn === 'consultoria_encerrar_vinculo') {
      const c = clientes.find((x) => x.id === args.p_cliente);
      if (!c || !((c.cliente_empresa_id === u.empresa_id && c.vinculo_status === 'ativo' && u.perfil === 'admin') || daSi(c))) negar();
      const era = c!.vinculo_status === 'ativo';
      Object.assign(c!, { vinculo_status: era ? 'revogado' : 'sem', vinculo_codigo: null, vinculo_expira: null, vinculo_revogado_em: era ? new Date().toISOString() : null });
      return null;
    }
    if (fn === 'consultoria_marcar_plano') {
      const a = (b.consultoria_achados ?? []).find((x) => x.id === args.p_achado);
      const ini = (b.iniciativas ?? []).find((x) => x.id === args.p_iniciativa && x.empresa_id === u.empresa_id);
      if (!a || !ativoAqui(a.cliente_id) || !ini || u.perfil === 'leitor') negar();
      Object.assign(a!, { cliente_iniciativa_id: ini!.id, cliente_plano_codigo: ini!.codigo, status: a!.status === 'aberto' ? 'em_plano' : a!.status });
      return null;
    }
    if (fn === 'consultoria_ligar_kpi') {
      const e = (b.consultoria_expectativas ?? []).find((x) => x.id === args.p_expectativa);
      if (!e || !ativoAqui(e.cliente_id) || u.perfil === 'leitor') negar();
      const k = args.p_kpi ? (b.kpis ?? []).find((x) => x.id === args.p_kpi && x.empresa_id === u.empresa_id) : null;
      if (args.p_kpi && !k) throw new Error('Um dos itens escolhidos não pertence à sua empresa.');
      Object.assign(e!, { cliente_kpi_id: k?.id ?? null, cliente_kpi_nome: k?.nome ?? null });
      return null;
    }
    throw new Error('Função desconhecida.');
  }

  /** Mesmo fluxo das funções doc_* do banco (0008), para o modo demonstração. */
  function fluxoDocumento(b: Banco, fn: string, args: Record<string, unknown>): unknown {
    const u = eu(); if (!u) throw new Error('Faça login.');
    const versoes = (b.documento_versoes ??= []); const aprov = (b.documento_aprovacoes ??= []);
    const docs = (b.documentos ??= []).filter((d) => d.empresa_id === u.empresa_id);
    const geridos = setorEDescendentes(b.setores ?? [], u.setor_id);
    const podeEditar = (docId: string) => { const d = docs.find((x) => x.id === docId); return !!d && podeEditarDocumento({ ...u, setores_geridos: geridos }, d); };
    const agora = new Date().toISOString();
    if (fn === 'doc_enviar_aprovacao') {
      const v = versoes.find((x) => x.id === args.p_versao && x.empresa_id === u.empresa_id);
      if (!v || !podeEditar(v.documento_id)) throw new Error('Sem permissão para enviar este documento.');
      if (v.status !== 'rascunho' && v.status !== 'reprovada') throw new Error('Esta versão já foi enviada.');
      if (!v.conteudo.trim() && !v.arquivo_caminho) throw new Error('Escreva o conteúdo ou anexe o arquivo antes de enviar.');
      const rev = [...new Set((args.p_revisores as string[] | null) ?? [])], apr = [...new Set((args.p_aprovadores as string[] | null) ?? [])];
      if (apr.length < 1 || apr.length > 10 || rev.length > 10) throw new Error('Escolha de 1 a 10 aprovadores (e até 10 revisores).');
      if (apr.includes(u.id)) throw new Error('Quem envia não pode aprovar a própria versão. Escolha outra pessoa.');
      v.status = 'em_aprovacao'; v.rodada += 1; v.enviado_em = agora;
      for (const [etapa, lista] of [['revisao', rev], ['aprovacao', apr]] as const)
        for (const id of lista) inserirBruto(b, 'documento_aprovacoes', { versao_id: v.id, rodada: v.rodada, etapa, aprovador_id: id, decisao: 'pendente', comentario: null, decidido_em: null });
      return null;
    }
    if (fn === 'doc_cancelar_envio') {
      const v = versoes.find((x) => x.id === args.p_versao && x.empresa_id === u.empresa_id);
      if (!v || !podeEditar(v.documento_id) || v.status !== 'em_aprovacao') throw new Error('Esta versão não está em aprovação.');
      aprov.filter((a) => a.versao_id === v.id && a.rodada === v.rodada && a.decisao === 'pendente').forEach((a) => { a.decisao = 'cancelado'; a.decidido_em = agora; });
      v.status = 'rascunho'; return null;
    }
    if (fn === 'doc_decidir') {
      const a = aprov.find((x) => x.id === args.p_aprovacao && x.aprovador_id === u.id);
      if (!a) throw new Error('Esta aprovação não é sua.');
      const v = versoes.find((x) => x.id === a.versao_id)!;
      if (a.decisao !== 'pendente' || v.status !== 'em_aprovacao' || a.rodada !== v.rodada) throw new Error('Esta aprovação já foi encerrada.');
      const daRodada = aprov.filter((x) => x.versao_id === v.id && x.rodada === v.rodada);
      if (a.etapa === 'aprovacao' && daRodada.some((x) => x.etapa === 'revisao' && x.decisao === 'pendente')) throw new Error('Aguarde a etapa de revisão terminar.');
      const comentario = String(args.p_comentario ?? '').trim().slice(0, 2000);
      if (!args.p_aprovar && !comentario) throw new Error('Explique o motivo da reprovação.');
      a.decisao = args.p_aprovar ? 'aprovado' : 'reprovado'; a.comentario = comentario || null; a.decidido_em = agora;
      if (!args.p_aprovar) {
        daRodada.filter((x) => x.decisao === 'pendente').forEach((x) => { x.decisao = 'cancelado'; x.decidido_em = agora; });
        v.status = 'reprovada'; return 'reprovada';
      }
      if (daRodada.some((x) => x.decisao === 'pendente')) return 'em_aprovacao';
      const d = docs.find((x) => x.id === v.documento_id)!;
      versoes.filter((x) => x.documento_id === d.id && x.status === 'aprovada').forEach((x) => { x.status = 'obsoleta'; });
      v.status = 'aprovada'; v.publicado_em = agora;
      const prox = new Date(); prox.setMonth(prox.getMonth() + d.periodicidade_meses);
      Object.assign(d, { status: 'vigente', versao_vigente_id: v.id, proxima_revisao: prox.toISOString().slice(0, 10) });
      return 'aprovada';
    }
    if (fn === 'doc_nova_revisao') {
      const d = docs.find((x) => x.id === args.p_documento);
      if (!d || !podeEditar(d.id)) throw new Error('Sem permissão.');
      if (d.status !== 'vigente') throw new Error('Só documentos vigentes abrem nova revisão.');
      const dele = versoes.filter((x) => x.documento_id === d.id);
      if (dele.some((x) => ['rascunho', 'em_aprovacao', 'reprovada'].includes(x.status))) throw new Error('Já existe uma revisão em andamento.');
      const vig = dele.find((x) => x.id === d.versao_vigente_id);
      return inserirBruto(b, 'documento_versoes', { documento_id: d.id, numero: Math.max(...dele.map((x) => x.numero)) + 1, criado_por: u.id,
        conteudo: vig?.conteudo ?? '', arquivo_caminho: vig?.arquivo_caminho ?? null, arquivo_nome: vig?.arquivo_nome ?? null }).id;
    }
    if (fn === 'doc_tornar_obsoleto') {
      const d = docs.find((x) => x.id === args.p_documento);
      if (!d || !podeEditar(d.id)) throw new Error('Sem permissão.');
      const dele = versoes.filter((x) => x.documento_id === d.id);
      aprov.filter((a) => a.decisao === 'pendente' && dele.some((x) => x.id === a.versao_id)).forEach((a) => { a.decisao = 'cancelado'; a.decidido_em = agora; });
      dele.filter((x) => x.status === 'aprovada' || x.status === 'em_aprovacao').forEach((x) => { x.status = 'obsoleta'; });
      Object.assign(d, { status: 'obsoleto', proxima_revisao: null });
      return null;
    }
    throw new Error(`Função ${fn} não existe.`);
  }

  const store: Store = {
    modo: 'local',

    async sessao() { return sessaoAtual(); },
    async entrar({ empresa, usuario, senha }) {
      const NEGADO = 'Empresa, usuário ou senha incorretos.';
      const b = banco(); migrar(b); salvar(b);
      const emp = (b.empresas ?? []).find((e) => e.codigo === empresa.trim().toLowerCase());
      const alvo = usuario.trim().toLowerCase();
      const u = emp && (b.usuarios ?? []).find((x) => x.empresa_id === emp.id && x.ativo
        && (alvo.includes('@') ? x.email.toLowerCase() === alvo : x.login === alvo));
      const contas = ler<Conta[]>(K_CONTAS, []);
      const c = u ? contas.find((x) => x.userId === u.id) : undefined;
      // Calcula o hash mesmo sem conta, para o tempo de resposta não revelar quem existe.
      const calculado = await hashSenha(senha, c?.sal ?? b64(new Uint8Array(16)));
      const ok = c && (c.hash ? iguais(calculado, c.hash) : c.senha === senha);
      if (!c || !ok) throw new Error(NEGADO);
      if (!c.hash) { // conta antiga, de antes do hash: atualiza na hora
        Object.assign(c, await novaCredencial(senha)); delete c.senha; gravar(K_CONTAS, contas);
      }
      gravar(K_SESSAO, { userId: c.userId, email: c.email }); avisarSessao();
    },
    async criarConta({ empresa, nome, codigo, login, email, senha }) {
      const contas = ler<Conta[]>(K_CONTAS, []);
      if (contas.some((c) => c.email.toLowerCase() === email.toLowerCase())) throw new Error('Este e-mail já tem conta.');
      const b = banco(); migrar(b);
      void codigo; // o código segue sempre o nome (como no banco)
      const cod = codigoDe(empresa);
      if (!RE_CODIGO.test(cod)) throw new Error('Nome da empresa: use ao menos 3 letras ou números.');
      if ((b.empresas ?? []).some((e) => e.codigo === cod)) throw new Error('Já existe uma empresa com esse nome. Use um nome diferente (ex.: com a cidade).');
      const lg = login ? login.trim().toLowerCase() : loginDe(email);
      if (!RE_LOGIN.test(lg)) throw new Error('Usuário: letras minúsculas, números, ponto, hífen ou sublinhado.');
      const userId = crypto.randomUUID();
      gravar(K_CONTAS, [...contas, { userId, email, ...(await novaCredencial(senha)) }]);

      const emp = { id: crypto.randomUUID(), nome: empresa, codigo: cod, ...DEFAULTS.empresas!() } as Tabelas['empresas'];
      (b.empresas ??= []).push(emp);
      (b.usuarios ??= []).push({ id: userId, empresa_id: emp.id, nome, email, login: lg, ...DEFAULTS.usuarios!(), perfil: 'admin' } as Usuario);
      criarCategorias(b, userId);
      (b.identidade ??= []).push({ empresa_id: emp.id, missao: null, visao: null, proposito: null });
      (b.perspectivas ??= []).push(...PERSPECTIVAS_PADRAO.map((p) => ({ id: crypto.randomUUID(), empresa_id: emp.id, ...p })));
      salvar(b);
      gravar(K_SESSAO, { userId, email }); avisarSessao();
      return 'pronto';
    },
    async concluirCadastro() { /* no modo demonstração a empresa nasce junto com a conta */ },
    async sair() { localStorage.removeItem(K_SESSAO); avisarSessao(); },
    async esqueciSenha() { /* no modo demonstração não há e-mail */ },
    async trocarSenha(nova) {
      const s = sessaoAtual(); if (!s) return;
      const cred = await novaCredencial(nova);
      gravar(K_CONTAS, ler<Conta[]>(K_CONTAS, []).map((c) => (c.userId === s.userId ? { userId: c.userId, email: c.email, ...cred } : c)));
    },
    aoMudarSessao(cb) { ouvintesSessao.add(cb); return () => { ouvintesSessao.delete(cb); }; },

    async listar(t, filtro = {}) {
      const linhas = ((banco()[t] ?? []) as Tabelas[typeof t][]).filter((l) => casa(l as object, filtro));
      if (t.startsWith('financeiro_')) { // milhares de linhas: decide a permissão uma vez por escopo
        const cache = new Map<string, boolean>();
        return linhas.filter((l) => {
          const r = l as unknown as { empresa_id: string; cliente_id: string | null };
          const k = `${r.empresa_id}|${r.cliente_id ?? ''}`;
          if (!cache.has(k)) cache.set(k, finPodeLer(r.empresa_id, r.cliente_id ?? null));
          return cache.get(k)!;
        });
      }
      return linhas.filter((l) => visivel(t, l as never));
    },
    async inserir(t, linha) {
      if (t === 'modulos_restritos' && eu()?.perfil !== 'admin') throw new Error('permission denied');
      if (t.startsWith('rh_')) { // como a RLS: confere antes de gravar
        const prova = inserirBruto(banco(), t, linha) as unknown as Record<string, unknown>;
        if (!podeMudar(t, prova)) throw new Error('permission denied');
        if (t === 'rh_colaboradores' && prova.gestor_id && cicloGestor(banco(), prova.id as string, prova.gestor_id as string)) throw new Error('Essa pessoa já está acima do gestor escolhido.');
      }
      const b = banco(); const nova = inserirBruto(b, t, linha); salvar(b); avisarMudanca(t); return nova;
    },
    async atualizar(t, onde, patch) {
      const b = banco();
      for (const l of (b[t] ?? []) as Tabelas[typeof t][]) {
        if (!podeMudar(t, l as never) || !casa(l as object, onde)) continue;
        const velha = { ...l };
        Object.assign(l as object, patch);
        if (t === 'consultoria_clientes') nomesConsultoria(b, l as Tabelas['consultoria_clientes']);
        if (t === 'rh_colaboradores') {
          const c = l as Tabelas['rh_colaboradores'];
          if (c.gestor_id && cicloGestor(b, c.id, c.gestor_id)) { Object.assign(c, velha); throw new Error('Essa pessoa já está acima do gestor escolhido.'); }
          c.atualizado_em = new Date().toISOString();
        }
        if (t === 'financeiro_orcamento_valores') {
          try { checarOrcamento(b, velha as Tabelas['financeiro_orcamento_valores']); checarOrcamento(b, l as Tabelas['financeiro_orcamento_valores']); }
          catch (e) { Object.assign(l as object, velha); throw e; }
        }
        if (t === 'acoes') {
          aplicarConclusao(l as Tabelas['acoes'], velha as Tabelas['acoes']);
          tocarIniciativa(b, (l as Tabelas['acoes']).iniciativa_id);
        }
        if (t === 'notas') (l as Tabelas['notas']).atualizado_em = new Date().toISOString();
        if (t === 'empresas') { // como o gatilho do banco: o código segue o nome e não pode repetir
          const e = l as Tabelas['empresas']; e.codigo = codigoDe(e.nome);
          if ((b.empresas ?? []).some((o) => o.id !== e.id && o.codigo === e.codigo)) { Object.assign(e, velha); throw new Error('Já existe uma empresa com esse nome.'); }
        }
        if (t === 'nao_conformidades') {
          const n = l as Tabelas['nao_conformidades'], v = velha as Tabelas['nao_conformidades'];
          Object.assign(n, { numero: v.numero, ano: v.ano, registrado_por: v.registrado_por, atualizado_em: new Date().toISOString() });
          if (n.status !== v.status) {
            if (n.status === 'encerrada' && n.eficaz == null) { Object.assign(n, v); throw new Error('Para encerrar, informe se a ação foi eficaz.'); }
            if (n.status === 'cancelada' && !n.motivo_cancelamento?.trim()) { Object.assign(n, v); throw new Error('Informe o motivo do cancelamento.'); }
            const fim = n.status === 'encerrada' || n.status === 'cancelada';
            n.encerrada_em = fim ? new Date().toISOString() : null; n.encerrada_por = fim ? eu()?.id ?? null : null;
          }
        }
        if (t === 'ferramentas') (l as Tabelas['ferramentas']).atualizado_em = new Date().toISOString();
        if (t === 'documentos') { const d = l as Tabelas['documentos']; Object.assign(d, { status: (velha as Tabelas['documentos']).status }); d.codigo = d.codigo.toUpperCase(); }
        if (t === 'documento_versoes') {
          const v = velha as Tabelas['documento_versoes'];
          if (v.status !== 'rascunho' && v.status !== 'reprovada') Object.assign(l as object, velha); // como a RLS: só rascunho se edita
          else (l as Tabelas['documento_versoes']).atualizado_em = new Date().toISOString();
        }
      }
      salvar(b); avisarMudanca(t);
    },
    async remover(t, onde) {
      const b = banco();
      (b[t] as unknown[]) = ((b[t] ?? []) as object[]).filter((l) => !(podeMudar(t, l as never) && casa(l, onde)));
      cascata(b);
      salvar(b); avisarMudanca(t);
    },

    async rpc(fn, args = {}) {
      const b = banco();
      if (fn.startsWith('doc_')) {
        const r = fluxoDocumento(b, fn, args);
        salvar(b); (['documentos', 'documento_versoes', 'documento_aprovacoes'] as const).forEach(avisarMudanca);
        return r as never;
      }
      if (fn.startsWith('consultoria_')) {
        const r = fluxoConsultoria(b, fn, args);
        salvar(b); (['consultoria_clientes', 'consultoria_achados', 'consultoria_expectativas'] as const).forEach(avisarMudanca);
        return r as never;
      }
      if (fn === 'financeiro_importar') { // como a função do banco (0019): mesma chave = atualiza
        const u = eu(); const cliente = (args.p_cliente as string | null) ?? null;
        if (!u || !finPodeEditar(u.empresa_id, cliente)) throw new Error('SEM_PERMISSAO');
        const linhas = args.p_linhas as Partial<Tabelas['financeiro_lancamentos']>[];
        if (!Array.isArray(linhas) || linhas.length > 2000) throw new Error('LOTE_INVALIDO');
        let inseridos = 0, atualizados = 0;
        const lista = (b.financeiro_lancamentos ??= []);
        for (const ln of linhas) {
          const atual = lista.find((x) => x.empresa_id === u.empresa_id && (x.cliente_id ?? null) === cliente && x.chave === ln.chave);
          const dados = { ...ln, status: ln.status ?? 'aberto', importacao_id: (args.p_importacao as string) ?? null };
          if (atual) { Object.assign(atual, dados, { categoria_id: ln.categoria_id ?? atual.categoria_id, atualizado_em: new Date().toISOString() }); atualizados++; }
          else { inserirBruto(b, 'financeiro_lancamentos', { ...dados, cliente_id: cliente }); inseridos++; }
        }
        salvar(b); avisarMudanca('financeiro_lancamentos');
        return { inseridos, atualizados } as never;
      }
      if (fn === 'gerar_recorrentes') {
        const inicio = `${args.p_ano}-${String(args.p_mes).padStart(2, '0')}-01`;
        const u = eu(); if (!u) return 0 as never;
        const lancs = (b.fin_lancamentos ?? []).filter((l) => l.usuario_id === u.id);
        let n = 0;
        for (const l of lancs.filter((x) => x.recorrente_mensal && x.data < inicio)) {
          if (lancs.some((g) => g.origem_id === l.id && g.data.slice(0, 7) === inicio.slice(0, 7))) continue;
          const { id: _id, ...resto } = l; // eslint-disable-line @typescript-eslint/no-unused-vars
          inserirBruto(b, 'fin_lancamentos', { ...resto, data: inicio, pago: false, recorrente_mensal: false, origem_id: l.id });
          n++;
        }
        salvar(b); if (n) avisarMudanca('fin_lancamentos');
        return n as never;
      }
      if (fn === 'trocar_plano') {
        const u = eu(); if (!u || u.perfil !== 'admin') throw new Error('Somente o Administrador.');
        (b.empresas ?? []).filter((e) => e.id === u.empresa_id).forEach((e) => { e.plano = args.p_plano as Tabelas['empresas']['plano']; });
        salvar(b); avisarMudanca('empresas');
        return null as never;
      }
      if (fn === 'criar_convite') {
        const u = eu(); if (!u || u.perfil !== 'admin') throw new Error('Somente o Administrador.');
        const c = inserirBruto(b, 'convites', {
          email: String(args.p_email).trim().toLowerCase(), nome: String(args.p_nome).trim(),
          perfil: args.p_perfil as Tabelas['convites']['perfil'], setor_id: (args.p_setor as string) || null,
        });
        salvar(b); avisarMudanca('convites');
        return c.id as never;
      }
      if (fn === 'apagar_dados_exemplo') {
        const u = eu(); if (!u) return null as never;
        for (const t of Object.keys(b) as Tabela[]) {
          (b[t] as unknown[]) = ((b[t] ?? []) as unknown as Record<string, unknown>[])
            .filter((l) => !(l.exemplo === true && l.empresa_id === u.empresa_id));
        }
        salvar(b);
        return null as never;
      }
      throw new Error(`Função ${fn} não existe no modo demonstração.`);
    },

    async funcao() { /* sem e-mail no modo demonstração */ },
    async chamar() { throw new Error('A IA não está disponível no modo demonstração.'); },
    assinarLinha(t, id, cb) {
      // Outras abas do mesmo navegador fazem o papel das outras pessoas.
      const ouvir = (e: StorageEvent) => {
        if (e.key !== K_BANCO || !e.newValue) return;
        const l = ((JSON.parse(e.newValue) as Banco)[t] as { id: string }[] | undefined)?.find((x) => x.id === id);
        if (l) { cb(l as never); avisarMudanca(t); }
      };
      window.addEventListener('storage', ouvir);
      return () => window.removeEventListener('storage', ouvir);
    },
    sala(topico, eu, aoMudarPresenca, aoReceber) {
      const bc = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(`gestor:${topico}`);
      const vistos = new Map<string, { p: { id: string; nome: string; cor: string }; em: number }>([[eu.id, { p: eu, em: Date.now() }]]);
      const publicar = () => aoMudarPresenca([...vistos.values()].map((v) => v.p));
      const pulso = () => bc?.postMessage({ tipo: 'aqui', p: eu });
      bc?.addEventListener('message', (m) => {
        const d = m.data as { tipo: string; p?: { id: string; nome: string; cor: string }; evento?: string; dados?: Record<string, unknown>; de?: string };
        if (d.tipo === 'aqui' && d.p) { const novo = !vistos.has(d.p.id); vistos.set(d.p.id, { p: d.p, em: Date.now() }); if (novo) { publicar(); pulso(); } }
        if (d.tipo === 'saiu' && d.p) { vistos.delete(d.p.id); publicar(); }
        if (d.tipo === 'msg' && d.evento && aoReceber) aoReceber(d.evento, d.dados ?? {}, d.de ?? '');
      });
      const t = setInterval(() => {
        pulso(); const agora = Date.now(); let mudou = false;
        for (const [k, v] of vistos) if (k !== eu.id && agora - v.em > 8000) { vistos.delete(k); mudou = true; }
        if (mudou) publicar();
      }, 3000);
      pulso(); publicar();
      return {
        enviar(evento, dados) { bc?.postMessage({ tipo: 'msg', evento, dados, de: eu.id }); },
        sair() { clearInterval(t); bc?.postMessage({ tipo: 'saiu', p: eu }); bc?.close(); },
      };
    },

    async enviarAnexo(caminho, arquivo, _bucket) {
      if (arquivo.size > 2 * 1024 * 1024) throw new Error('No modo demonstração o anexo pode ter até 2 MB.');
      const url = await new Promise<string>((ok, falha) => {
        const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = falha; r.readAsDataURL(arquivo);
      });
      try { localStorage.setItem(`gestor:anexo:${caminho}`, url); }
      catch { throw new Error('Sem espaço no navegador para este anexo (modo demonstração).'); }
    },
    async linkAnexo(caminho) {
      const u = eu(); if (!u || !caminho.startsWith(u.empresa_id + '/')) throw new Error('Sem acesso a este arquivo.');
      const url = localStorage.getItem(`gestor:anexo:${caminho}`); if (!url) throw new Error('Arquivo não encontrado.');
      const blob = await (await fetch(url)).blob();
      return URL.createObjectURL(blob);
    },

    async enviarArquivo(_caminho, arquivo) {
      return await new Promise<string>((ok, falha) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result)); r.onerror = falha; r.readAsDataURL(arquivo);
      });
    },
  };
  return store;
}
