alter table public.org_settings
  add constraint settings_threshold_order check (match_auto_threshold > match_review_threshold),
  add constraint settings_outlier_min check (outlier_factor >= 1);

-- Con los permisos del usuario, RLS y las restricciones por columna siguen vigentes.
create function public.save_org_settings(
  p_company text, p_full_name text, p_auto numeric, p_review numeric,
  p_confidence numeric, p_factor numeric, p_samples integer
) returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  org uuid := public.current_org_id();
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  update public.organizations set name=btrim(p_company) where id=org;
  if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;
  update public.profiles set full_name=btrim(p_full_name) where id=auth.uid() and org_id=org;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
  update public.org_settings set
    match_auto_threshold=p_auto, match_review_threshold=p_review,
    low_confidence_threshold=p_confidence, outlier_factor=p_factor,
    outlier_min_samples=p_samples
  where org_id=org;
  if not found then raise exception 'SETTINGS_NOT_FOUND'; end if;
end;
$$;
revoke all on function public.save_org_settings(text,text,numeric,numeric,numeric,numeric,integer) from public,anon;
grant execute on function public.save_org_settings(text,text,numeric,numeric,numeric,numeric,integer) to authenticated;
