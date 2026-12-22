alter table public.material_rules
  add column message text,
  add constraint material_rules_no_self check (trigger_material_id is distinct from required_material_id),
  add constraint material_rules_name check (name ~ '[^[:space:]]'),
  add constraint material_rules_dependency unique nulls not distinct
    (org_id, trigger_material_id, trigger_category, required_material_id, mode, value);

-- Las claves compuestas ya protegen la organización. Verificar la categoría
-- con los datos actuales, incluso al reactivar una regla ya guardada.
create function public.validate_material_rule() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
declare
  required_category text;
begin
  new.message:=nullif(btrim(new.message),'');
  if tg_op='UPDATE' and not new.is_active and old.is_active
    and (to_jsonb(new)-'is_active')=(to_jsonb(old)-'is_active') then
    return new;
  end if;

  select category into required_category from public.materials
    where org_id=new.org_id and id=new.required_material_id and is_active for share;
  if not found then raise exception 'INVALID_RULE_MATERIAL'; end if;

  if new.trigger_material_id is not null then
    perform from public.materials where org_id=new.org_id
      and id=new.trigger_material_id and is_active for share;
    if not found then raise exception 'INVALID_RULE_MATERIAL'; end if;
  elsif new.trigger_category is not null then
    if new.trigger_category=required_category then raise exception 'SELF_TRIGGER_CATEGORY'; end if;
    perform from public.materials where org_id=new.org_id and is_active
      and category=new.trigger_category limit 1 for share;
    if not found then raise exception 'INVALID_RULE_CATEGORY'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.validate_material_rule() from public,anon,authenticated;
create trigger validate_material_rule before insert or update on public.material_rules
  for each row execute function public.validate_material_rule();
