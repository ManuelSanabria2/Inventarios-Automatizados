-- stock_balances tiene una fila por material y bodega, incluso al quedar en cero.
create view public.technician_overview with (security_invoker = true) as
select t.org_id, t.id, t.full_name, t.phone, t.is_active,
       count(s.material_id)::integer as item_count,
       coalesce(bool_or(s.balance < 0), false) as has_negative
from public.technicians t
left join public.warehouses w on w.org_id=t.org_id and w.technician_id=t.id
left join public.stock_balances s on s.org_id=t.org_id and s.warehouse_id=w.id and s.balance<>0
group by t.id;

revoke all on public.technician_overview from public, anon, authenticated;
grant select on public.technician_overview to authenticated;

-- Conservar el nombre que asigna el trigger de alta, sin cambiar la bodega.
create function public.sync_technician_warehouse_name() returns trigger
language plpgsql security invoker set search_path = pg_catalog as $$
begin
  update public.warehouses set name=new.full_name
  where org_id=new.org_id and technician_id=new.id and name=old.full_name;
  return new;
end;
$$;
revoke all on function public.sync_technician_warehouse_name() from public, anon, authenticated;
create trigger technicians_rename_warehouse after update of full_name on public.technicians
for each row when (old.full_name is distinct from new.full_name)
execute function public.sync_technician_warehouse_name();
