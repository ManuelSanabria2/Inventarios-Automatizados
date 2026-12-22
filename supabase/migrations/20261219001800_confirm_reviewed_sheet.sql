-- Una sola puerta de confirmación. El núcleo de 001100 conserva sus bloqueos,
-- la agrupación por material y la escritura atómica de movimientos y alias.
drop function public.confirm_sheet_review(uuid,integer,jsonb,jsonb);
create schema if not exists inventory_private;
revoke all on schema inventory_private from public,anon,authenticated;
alter function public.confirm_sheet(uuid,jsonb,boolean,jsonb) set schema inventory_private;
revoke all on function inventory_private.confirm_sheet(uuid,jsonb,boolean,jsonb) from public,anon,authenticated;

create function public.confirm_sheet(p_sheet_id uuid,p_lines jsonb,p_force_negative boolean,p_validation_snapshot jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  org uuid:=public.current_org_id();
  sh public.sheets%rowtype;
  expected jsonb;
  result jsonb;
  approved jsonb:=p_validation_snapshot->'shortages';
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into sh from public.sheets where org_id=org and id=p_sheet_id for update;
  if sh.status='confirmed' then raise exception 'SHEET_ALREADY_CONFIRMED'; end if;
  if sh.status is distinct from 'ready_for_review' then raise exception 'SHEET_NOT_CONFIRMABLE'; end if;
  if p_validation_snapshot->'reviewVersion' is distinct from to_jsonb(sh.review_version)
     or p_validation_snapshot->'header' is distinct from jsonb_build_object(
       'technician_id',sh.technician_id,'installation_id',sh.installation_id,'sheet_date',sh.sheet_date)
     or jsonb_typeof(approved) is distinct from 'array' then
    raise exception 'REVIEW_CONFLICT';
  end if;
  if (p_validation_snapshot->'requiresAcknowledgement'='true'::jsonb or p_force_negative is true)
     and p_validation_snapshot->'acknowledgedErrors' is distinct from 'true'::jsonb then
    raise exception 'ACKNOWLEDGEMENT_REQUIRED';
  end if;

  -- El primer candidato es la sugerencia inicial. El editor conserva la lista
  -- incluso después de elegir otro material y volver al original.
  select jsonb_agg(jsonb_build_object('line_id',id,'material_id',material_id,'quantity',quantity,'unit',unit)
    || case when user_edited and match_method='manual'
        and (candidates#>>'{0,materialId}') is distinct from material_id::text
        and public.normalize_text(raw_text)<>''
      then jsonb_build_object('learned_text',public.normalize_text(raw_text))
      else '{}'::jsonb end order by line_no)
  into expected from public.sheet_lines
  where org_id=org and sheet_id=sh.id and status<>'removed';
  if expected is null then raise exception 'INVALID_LINES'; end if;
  if p_lines is distinct from expected then raise exception 'REVIEW_CONFLICT'; end if;
  result:=inventory_private.confirm_sheet(sh.id,expected,p_force_negative,p_validation_snapshot);
  -- Un cambio entre revisión y bloqueo revierte incluso los alias y el snapshot.
  if result->'shortages' is distinct from approved then raise exception 'REVIEW_CONFLICT'; end if;
  return result;
end;
$$;
revoke all on function public.confirm_sheet(uuid,jsonb,boolean,jsonb) from public,anon;
grant execute on function public.confirm_sheet(uuid,jsonb,boolean,jsonb) to authenticated;

create unique index sheet_movement_once on public.inventory_movements(org_id,sheet_id,material_id,movement_type)
  where movement_type in ('consumption','consumption_reversal') and sheet_id is not null;

-- El saldo es el actual de la bodega que recibió el cargo. No se persiste otra copia.
create view public.sheet_consumption_summary with (security_invoker=true) as
select v.org_id,v.sheet_id,v.material_id,m.code,m.name,m.unit,-v.quantity as consumed,b.balance
from public.inventory_movements v
join public.materials m on m.id=v.material_id and m.org_id=v.org_id
join public.stock_balances b on b.org_id=v.org_id and b.warehouse_id=v.warehouse_id and b.material_id=v.material_id
where v.movement_type='consumption';
revoke all on public.sheet_consumption_summary from public,anon;
grant select on public.sheet_consumption_summary to authenticated;
