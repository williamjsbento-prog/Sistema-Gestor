import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { useNomes } from '@/hooks/useDadosBase';
import { Botao, Campo, Entrada, MaisDetalhes, Modal, Selecao, Texto, useAviso } from '@/components/ui';
import { podeCriarNoSetor } from '@/domain/permissions';
import { dentroDoLimite, textoUso } from '@/domain/planos';
import type { Kpi } from '@/types/db';

export const UNIDADES: Kpi['unidade'][] = ['%', 'número', 'R$', 'dias'];
export const REFERENCIAS: Kpi['referencia'][] = ['Maior Melhor', 'Menor Melhor'];
export const TIPOS_KPI: Kpi['tipo'][] = ['Resultado', 'Processo', 'Estrutura'];
export const PERIODICIDADES = ['Mensal', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'];

/** "+ Novo KPI": o essencial na frente, o resto em "Mais detalhes". */
export function FormKpi({ onFechar }: { onFechar: () => void }) {
  const { eu, plano } = useEu();
  const n = useNomes();
  const { dados: kpis } = useTabela('kpis');
  const { salvo, erro } = useAviso();
  const ir = useNavigate();
  const setoresPermitidos = n.setores.filter((s) => podeCriarNoSetor(eu, s.id));
  const [f, setF] = useState({
    nome: '', setor_id: eu.perfil === 'admin' ? '' : (setoresPermitidos[0]?.id ?? ''), responsavel_id: eu.id,
    unidade: '%' as Kpi['unidade'], referencia: 'Maior Melhor' as Kpi['referencia'], objetivo_id: '',
    tipo: 'Resultado' as Kpi['tipo'], formula: '', objetivo: '', periodicidade: 'Mensal', definicao_meta: '',
    fonte: '', coleta: '', tolerancia_amarelo: '10', observacao: '',
  });
  const usados = kpis.filter((k) => !k.exemplo).length;
  const noLimite = dentroDoLimite(plano, 'kpis', usados);
  const setorOk = podeCriarNoSetor(eu, f.setor_id || null);
  const tol = Number(f.tolerancia_amarelo.replace(',', '.'));
  const valido = f.nome.trim() && setorOk && noLimite && Number.isFinite(tol) && tol >= 0 && tol <= 100;
  const t = (v: string) => v.trim() || null;

  const salvar = async () => {
    if (!valido) return;
    try {
      const k = await store.inserir('kpis', {
        nome: f.nome.trim(), setor_id: f.setor_id || null, responsavel_id: f.responsavel_id || null,
        unidade: f.unidade, referencia: f.referencia, objetivo_id: f.objetivo_id || null, tipo: f.tipo,
        formula: t(f.formula), objetivo: t(f.objetivo), periodicidade: f.periodicidade, definicao_meta: t(f.definicao_meta),
        fonte: t(f.fonte), coleta: t(f.coleta), tolerancia_amarelo: tol, observacao: t(f.observacao),
      });
      salvo(); onFechar(); ir(`/kpis/${k.id}`);
    } catch (e) { erro((e as Error).message); }
  };

  return (
    <Modal titulo="Novo KPI" aberto onFechar={onFechar} largura="max-w-xl">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        {!noLimite && <p className="rounded-lg bg-roxo/5 p-3 text-sm text-roxo">Você já usa {textoUso(plano, 'kpis', usados)} do plano. Passe para o Profissional para criar mais.</p>}
        <Campo rotulo="Nome do KPI" obrigatorio><Entrada autoFocus value={f.nome} maxLength={200} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Satisfação dos clientes" /></Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Setor" obrigatorio={eu.perfil !== 'admin'}>
            <Selecao value={f.setor_id} onChange={(e) => setF({ ...f, setor_id: e.target.value })}>
              {eu.perfil === 'admin' && <option value="">Empresa toda</option>}
              {setoresPermitidos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Responsável">
            <Selecao value={f.responsavel_id} onChange={(e) => setF({ ...f, responsavel_id: e.target.value })}>
              <option value="">Ninguém</option>
              {n.usuarios.filter((u) => u.ativo !== false).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Unidade">
            <Selecao value={f.unidade} onChange={(e) => setF({ ...f, unidade: e.target.value as Kpi['unidade'] })}>{UNIDADES.map((u) => <option key={u}>{u}</option>)}</Selecao>
          </Campo>
          <Campo rotulo="Quanto mais, melhor?">
            <Selecao value={f.referencia} onChange={(e) => setF({ ...f, referencia: e.target.value as Kpi['referencia'] })}>
              <option value="Maior Melhor">Sim, maior é melhor</option><option value="Menor Melhor">Não, menor é melhor</option>
            </Selecao>
          </Campo>
        </div>
        <Campo rotulo="Objetivo estratégico" ajuda="o KPI aparece no mapa, dentro do objetivo">
          <Selecao value={f.objetivo_id} onChange={(e) => setF({ ...f, objetivo_id: e.target.value })}>
            <option value="">Nenhum</option>{n.objetivos.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}
          </Selecao>
        </Campo>
        <MaisDetalhes>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Tipo"><Selecao value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as Kpi['tipo'] })}>{TIPOS_KPI.map((x) => <option key={x}>{x}</option>)}</Selecao></Campo>
            <Campo rotulo="Periodicidade"><Selecao value={f.periodicidade} onChange={(e) => setF({ ...f, periodicidade: e.target.value })}>{PERIODICIDADES.map((x) => <option key={x}>{x}</option>)}</Selecao></Campo>
          </div>
          <Campo rotulo="Para que serve"><Texto value={f.objetivo} maxLength={1000} onChange={(e) => setF({ ...f, objetivo: e.target.value })} placeholder="O que este número mostra e por que importa" /></Campo>
          <Campo rotulo="Fórmula"><Entrada value={f.formula} maxLength={500} onChange={(e) => setF({ ...f, formula: e.target.value })} placeholder="Ex.: clientes satisfeitos ÷ clientes pesquisados × 100" /></Campo>
          <Campo rotulo="Como a meta é definida"><Entrada value={f.definicao_meta} maxLength={500} onChange={(e) => setF({ ...f, definicao_meta: e.target.value })} /></Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Fonte dos dados"><Entrada value={f.fonte} maxLength={300} onChange={(e) => setF({ ...f, fonte: e.target.value })} placeholder="Ex.: sistema de pesquisa" /></Campo>
            <Campo rotulo="Como coletar"><Entrada value={f.coleta} maxLength={300} onChange={(e) => setF({ ...f, coleta: e.target.value })} /></Campo>
          </div>
          <Campo rotulo="Tolerância do farol amarelo (%)" ajuda="quanto pode ficar fora da meta antes de ficar vermelho">
            <Entrada inputMode="decimal" value={f.tolerancia_amarelo} onChange={(e) => setF({ ...f, tolerancia_amarelo: e.target.value })} />
          </Campo>
          <Campo rotulo="Observação"><Texto value={f.observacao} maxLength={1000} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></Campo>
        </MaisDetalhes>
        <div className="flex justify-end gap-2 pt-2">
          <Botao type="button" variante="secundario" onClick={onFechar}>Cancelar</Botao>
          <Botao type="submit" disabled={!valido}>Criar KPI</Botao>
        </div>
      </form>
    </Modal>
  );
}
