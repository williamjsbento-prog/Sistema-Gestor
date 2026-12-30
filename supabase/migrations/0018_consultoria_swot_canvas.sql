-- Raio-X enxuto (8 perguntas) + Análise SWOT e Canvas da Dor no diagnóstico da consultoria.
alter table consultoria_diagnosticos
  add column if not exists swot jsonb not null default '{}'
    check (jsonb_typeof(swot) = 'object' and length(swot::text) <= 12000),
  add column if not exists canvas_dor jsonb not null default '{}'
    check (jsonb_typeof(canvas_dor) = 'object' and length(canvas_dor::text) <= 30000);

grant insert (swot, canvas_dor) on consultoria_diagnosticos to authenticated;
grant update (swot, canvas_dor) on consultoria_diagnosticos to authenticated;
