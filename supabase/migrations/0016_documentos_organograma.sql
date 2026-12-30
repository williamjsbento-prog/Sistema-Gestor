-- =====================================================================
-- 0016 — Documentos (recursos de mercado), organograma e travas de plano
--  * documentos: leitura obrigatória por setor, palavras-chave, validade
--    (licenças, alvarás, normas externas) e dois tipos novos
--  * fotos: o Administrador pode pôr a foto das pessoas da própria empresa
--  * iniciativas: SMART e investimento previsto só no plano Profissional
-- =====================================================================
alter table documentos drop constraint documentos_tipo_check;
alter table documentos add constraint documentos_tipo_check
  check (tipo in ('procedimento','instrucao','politica','manual','formulario','registro','externo','licenca','outro'));
alter table documentos add column leitura_obrigatoria boolean not null default false;
-- Vazio = toda a empresa. Cada setor inclui os subsetores.
alter table documentos add column publico_setores uuid[] not null default '{}' check (cardinality(publico_setores) <= 100);
alter table documentos add column palavras_chave text check (char_length(palavras_chave) <= 300);
alter table documentos add column validade date;
grant insert (leitura_obrigatoria, publico_setores, palavras_chave, validade) on documentos to authenticated;
grant update (leitura_obrigatoria, publico_setores, palavras_chave, validade) on documentos to authenticated;

-- Setores do público precisam ser da mesma empresa.
create or replace function trg_documentos_publico() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from unnest(new.publico_setores) s(id)
             where not exists (select 1 from setores x where x.id = s.id and x.empresa_id = new.empresa_id)) then
    raise exception 'REFERENCIA_INVALIDA:publico_setores' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger documentos_publico before insert or update of publico_setores on documentos
  for each row execute function trg_documentos_publico();
revoke execute on function trg_documentos_publico() from public, anon, authenticated;

-- Foto: além da própria, o Administrador grava a de quem é da empresa dele.
create policy fotos_admin_write on storage.objects for all to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = 'fotos' and is_admin()
         and exists (select 1 from usuarios u where u.id::text = (storage.foldername(name))[2] and u.empresa_id = current_empresa_id()))
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = 'fotos' and is_admin()
         and exists (select 1 from usuarios u where u.id::text = (storage.foldername(name))[2] and u.empresa_id = current_empresa_id()));

-- SMART guiado e investimento previsto: recursos do Profissional (a tela já mostra cadeado).
create or replace function trg_iniciativas_plano() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and current_plano() is distinct from 'profissional'
     and (new.smart is distinct from old.smart or new.investimento_previsto is distinct from old.investimento_previsto) then
    raise exception 'RECURSO_PROFISSIONAL' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger iniciativas_plano before update of smart, investimento_previsto on iniciativas
  for each row execute function trg_iniciativas_plano();
revoke execute on function trg_iniciativas_plano() from public, anon, authenticated;
