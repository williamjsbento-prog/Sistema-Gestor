import { MessageSquare, TrendingUp, UserRound } from 'lucide-react';
import { useTabela } from '@/hooks/useTabela';
import { Cartao, TelaVazia, cx } from '@/components/ui';
import { hojeISO } from '@/domain/calc';
import { COR_TIPO_FEEDBACK, NOME_CONTRATO, NOME_ESCOLARIDADE, NOME_MOTIVO_SALARIO, NOME_SITUACAO, NOME_TIPO_FEEDBACK, historicoSalarial, tempoDeCasa } from '@/domain/rh';
import { fmtData, fmtMoeda, fmtPct } from '@/lib/format';
import { useRh } from '@/pages/rh/acesso';

/** Meu espaço › Meu RH: os próprios dados, o próprio salário e os feedbacks liberados (RLS: só o próprio). */
export function MeuRh() {
  const { meu, carregando } = useRh();
  const { dados: cargos } = useTabela('rh_cargos');
  const { dados: salarios } = useTabela('rh_salarios');
  const { dados: feedbacks } = useTabela('rh_feedbacks');
  if (carregando) return null;
  if (!meu) return <TelaVazia icone={<UserRound size={28} />} titulo="Seu cadastro no RH ainda não está ligado a você" texto="Quando o RH ligar seu cadastro ao seu usuário, seus dados, seu histórico salarial e seus feedbacks aparecem aqui." />;
  const hoje = hojeISO();
  const hist = historicoSalarial(salarios, meu.id);
  const meus = feedbacks.filter((f) => f.colaborador_id === meu.id && f.visivel_colaborador).sort((a, b) => b.data.localeCompare(a.data));
  return (
    <div className="mt-3 grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Cartao>
          <h3 className="mb-2 flex items-center gap-1.5 font-semibold"><UserRound size={17} /> Meus dados</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <div><dt className="text-xs text-texto-sec">Cargo</dt><dd>{cargos.find((c) => c.id === meu.cargo_id)?.nome ?? '—'}</dd></div>
            <div><dt className="text-xs text-texto-sec">Situação</dt><dd>{NOME_SITUACAO[meu.situacao]}</dd></div>
            <div><dt className="text-xs text-texto-sec">Admissão</dt><dd>{meu.admissao ? `${fmtData(meu.admissao)} (${tempoDeCasa(meu.admissao, hoje)})` : '—'}</dd></div>
            <div><dt className="text-xs text-texto-sec">Contrato</dt><dd>{NOME_CONTRATO[meu.tipo_contrato]}</dd></div>
            <div><dt className="text-xs text-texto-sec">Escolaridade</dt><dd>{meu.escolaridade ? NOME_ESCOLARIDADE[meu.escolaridade] : '—'}</dd></div>
            <div><dt className="text-xs text-texto-sec">Nascimento</dt><dd>{fmtData(meu.nascimento)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-texto-sec">Algo errado? Peça a correção ao RH.</p>
        </Cartao>
        <Cartao>
          <h3 className="mb-2 flex items-center gap-1.5 font-semibold"><TrendingUp size={17} /> Meu histórico salarial</h3>
          {hist.length ? (
            <table className="w-full text-sm"><tbody>{hist.map((s) => (
              <tr key={s.id} className="border-t border-borda first:border-0">
                <td className="py-1.5 tabular-nums text-texto-sec">{fmtData(s.vigencia)}</td>
                <td className="py-1.5 text-right tabular-nums">{fmtMoeda(s.valor)}</td>
                <td className="py-1.5 pl-3 text-right text-xs tabular-nums">{s.variacao != null ? `${s.variacao > 0 ? '+' : ''}${fmtPct(s.variacao)}` : ''}</td>
                <td className="py-1.5 pl-3">{NOME_MOTIVO_SALARIO[s.motivo]}</td>
              </tr>
            ))}</tbody></table>
          ) : <p className="text-sm text-texto-sec">Nenhum registro.</p>}
        </Cartao>
      </div>
      <Cartao>
        <h3 className="mb-2 flex items-center gap-1.5 font-semibold"><MessageSquare size={17} /> Meus feedbacks</h3>
        {meus.length ? (
          <ul className="space-y-3">{meus.map((f) => (
            <li key={f.id} className="rounded-lg border border-borda p-3">
              <div className="mb-1 flex items-center gap-2 text-xs"><span className={cx('rounded-full px-2 py-0.5 font-medium', COR_TIPO_FEEDBACK[f.tipo])}>{NOME_TIPO_FEEDBACK[f.tipo]}</span><span className="text-texto-sec">{fmtData(f.data)}</span></div>
              <p className="whitespace-pre-line text-sm">{f.texto}</p>
              {f.combinados && <p className="mt-1 text-sm"><b>Combinados:</b> {f.combinados}</p>}
            </li>
          ))}</ul>
        ) : <p className="text-sm text-texto-sec">Nenhum feedback liberado para você ainda.</p>}
      </Cartao>
    </div>
  );
}
