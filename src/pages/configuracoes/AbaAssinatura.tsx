import { Check } from 'lucide-react';
import { useEu } from '@/auth/AuthProvider';
import { store } from '@/store';
import { useTabela } from '@/hooks/useTabela';
import { Botao, Cartao, cx, useAviso } from '@/components/ui';
import { LIMITES, PLANOS, so_profissional, textoUso } from '@/domain/planos';
import { CRITERIOS_ESFORCO, CRITERIOS_IMPACTO, iniciativaAtiva } from '@/domain/calc';
import type { Plano } from '@/types/db';

const ROTULO_CRITERIO: Record<string, string> = {
  estrategia: 'Estratégia', cliente: 'Cliente', financeiro: 'Financeiro', risco: 'Risco',
  custo: 'Custo', prazo: 'Prazo', pessoas: 'Pessoas', complexidade: 'Complexidade',
};

export function AbaAssinatura() {
  const { empresa, plano } = useEu();
  const { salvo, erro } = useAviso();
  const u = useTabela('usuarios').dados.filter((x) => x.ativo && !x.exemplo);
  const s = useTabela('setores').dados.filter((x) => !x.exemplo);
  const o = useTabela('objetivos').dados.filter((x) => !x.exemplo);
  const k = useTabela('kpis').dados.filter((x) => !x.exemplo);
  const inis = useTabela('iniciativas').dados.filter((x) => !x.exemplo);
  const acoes = useTabela('acoes').dados;
  const ativas = inis.filter((i) => iniciativaAtiva(i, acoes.filter((a) => a.iniciativa_id === i.id)));

  const uso = [
    textoUso(plano, 'usuarios', u.length), textoUso(plano, 'setores', s.length),
    textoUso(plano, 'objetivos', o.length), textoUso(plano, 'kpis', k.length),
    textoUso(plano, 'planos', ativas.filter((i) => i.tipo === 'plano').length),
    textoUso(plano, 'projetos', ativas.filter((i) => i.tipo !== 'plano').length),
  ];

  // A coluna empresas.plano não é editável pela API: a troca passa pela função trocar_plano,
  // que valida o rebaixamento (e, com a cobrança, será feita só pelo webhook do gateway).
  const trocar = (p: Plano) => store.rpc('trocar_plano', { p_plano: p }).then(salvo).catch((e) => erro(e.message));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {(['essencial', 'profissional'] as Plano[]).map((p) => (
          <Cartao key={p} className={cx(p === plano && 'ring-2', p === 'profissional' ? 'ring-roxo' : 'ring-primary')}>
            <div className="flex items-center justify-between">
              <span className="rounded-full px-2.5 py-0.5 text-sm font-semibold text-white" style={{ background: PLANOS[p].cor }}>{PLANOS[p].nome}</span>
              <span className="font-semibold">{PLANOS[p].preco}</span>
            </div>
            <ul className="mt-3 space-y-1 text-sm text-texto-sec">
              <li>Até {LIMITES[p].usuarios} usuários</li>
              {p === 'essencial'
                ? <li>3 setores, 12 objetivos, 15 KPIs, 20 planos e 10 projetos ativos</li>
                : <>{Object.values(so_profissional).map((f) => <li key={f} className="flex gap-1"><Check size={14} className="mt-0.5 text-roxo" />{f}</li>)}</>}
            </ul>
            {p === plano
              ? <p className="mt-4 text-sm font-medium text-primary">Seu plano atual</p>
              : <Botao className="mt-4" variante={p === 'profissional' ? 'primario' : 'secundario'} onClick={() => trocar(p)}>Mudar para {PLANOS[p].nome}</Botao>}
          </Cartao>
        ))}
      </div>
      <Cartao>
        <p className="mb-2 font-medium">Uso atual</p>
        <ul className="grid gap-1 text-sm text-texto-sec sm:grid-cols-3">{uso.map((t) => <li key={t}>{t}</li>)}</ul>
      </Cartao>
      {plano === 'profissional' && (
        <Cartao>
          <p className="mb-1 font-medium">Pesos da matriz Impacto × Esforço</p>
          <p className="mb-3 text-sm text-texto-sec">Quanto maior o peso, mais o critério conta na média.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[{ t: 'Impacto', c: CRITERIOS_IMPACTO }, { t: 'Esforço', c: CRITERIOS_ESFORCO }].map((g) => (
              <div key={g.t}>
                <p className="mb-2 text-sm font-semibold">{g.t}</p>
                {g.c.map((c) => (
                  <label key={c} className="mb-2 flex items-center justify-between gap-2 text-sm">
                    {ROTULO_CRITERIO[c]}
                    <input type="number" min={0} max={10} className="w-20 rounded-lg border border-borda px-2 py-1"
                      defaultValue={empresa.pesos_matriz[c]}
                      onBlur={(e) => store.atualizar('empresas', { id: empresa.id }, { pesos_matriz: { ...empresa.pesos_matriz, [c]: Number(e.target.value) } }).then(salvo)} />
                  </label>
                ))}
              </div>
            ))}
          </div>
        </Cartao>
      )}
    </div>
  );
}
