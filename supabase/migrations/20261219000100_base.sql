create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- La inmutabilidad presupone reglas de diccionario fijas. Si cambian,
-- recalcular nombres y alias mediante UPDATE antes de volver a buscar.
create function public.immutable_unaccent(text) returns text
language sql immutable strict parallel safe
set search_path = pg_catalog
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, $1);
$$;

-- Casos en tests/normalize_text.sql: 'CÓDO 3/4"' -> 'codo 3/4 in',
-- '1/2 PULGADAS' -> '1/2 in', 'Ø20  x  3 mm' -> 'o20 x 3 mm'.
create function public.normalize_text(text) returns text
language sql immutable strict parallel safe
set search_path = pg_catalog
as $$
  select btrim(regexp_replace(
    regexp_replace(lower(public.immutable_unaccent($1)),
                   '"|\mpulg(adas)?\M', ' in ', 'g'),
    '[^[:alnum:]/.]+', ' ', 'g'));
$$;

create function public.set_updated_at() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references public.organizations(id),
  full_name text not null check (full_name ~ '[^[:space:]]'),
  role text not null default 'owner' check (role = 'owner'),
  created_at timestamptz not null default now()
);

create function public.current_org_id() returns uuid
language sql security definer stable set search_path = pg_catalog as $$
  select org_id from public.profiles where id = auth.uid();
$$;

create table public.org_settings (
  org_id uuid primary key references public.organizations(id),
  match_auto_threshold numeric not null default 0.85 check (match_auto_threshold between 0 and 1),
  match_review_threshold numeric not null default 0.50 check (match_review_threshold between 0 and match_auto_threshold),
  low_confidence_threshold numeric not null default 0.70 check (low_confidence_threshold between 0 and 1),
  outlier_factor numeric not null default 2.0 check (outlier_factor > 0 and outlier_factor < 'Infinity'),
  outlier_min_samples integer not null default 5 check (outlier_min_samples > 0)
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  code text not null check (code ~ '[^[:space:]]'),
  name text not null,
  normalized_name text not null check (normalized_name <> ''),
  unit text not null check (unit ~ '[^[:space:]]'),
  category text,
  min_stock numeric(14,3) check (min_stock >= 0 and min_stock <> 'NaN'),
  max_reasonable_qty numeric(14,3) check (max_reasonable_qty > 0 and max_reasonable_qty <> 'NaN'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code),
  unique (org_id, id)
);

create trigger materials_updated_at before update on public.materials
for each row execute function public.set_updated_at();

create table public.material_aliases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  material_id uuid not null,
  alias text not null,
  normalized_alias text not null check (normalized_alias <> ''),
  source text not null default 'manual' check (source in ('manual', 'learned', 'import')),
  created_at timestamptz not null default now(),
  foreign key (org_id, material_id) references public.materials(org_id, id),
  unique (org_id, normalized_alias)
);

create function public.normalize_material_name() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  new.normalized_name := public.normalize_text(new.name);
  return new;
end;
$$;

create function public.normalize_material_alias() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  new.normalized_alias := public.normalize_text(new.alias);
  return new;
end;
$$;

create trigger materials_normalize before insert or update on public.materials
for each row execute function public.normalize_material_name();
create trigger aliases_normalize before insert or update on public.material_aliases
for each row execute function public.normalize_material_alias();

create index materials_name_trgm on public.materials using gin (normalized_name extensions.gin_trgm_ops);
create index aliases_alias_trgm on public.material_aliases using gin (normalized_alias extensions.gin_trgm_ops);

create table public.technicians (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  full_name text not null check (full_name ~ '[^[:space:]]'),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, id)
);

create table public.installations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  code text not null check (code ~ '[^[:space:]]'),
  name text not null check (name ~ '[^[:space:]]'),
  address text,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  unique (org_id, code)
);

create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  kind text not null check (kind in ('main', 'technician')),
  technician_id uuid unique,
  name text not null check (name ~ '[^[:space:]]'),
  foreign key (org_id, technician_id) references public.technicians(org_id, id),
  check ((kind = 'technician') = (technician_id is not null))
);

create unique index warehouses_one_main on public.warehouses(org_id) where kind = 'main';

create function public.initialize_organization() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  insert into public.org_settings (org_id) values (new.id);
  insert into public.warehouses (org_id, kind, name)
  values (new.id, 'main', 'Bodega principal');
  return new;
end;
$$;

create trigger organizations_initialize after insert on public.organizations
for each row execute function public.initialize_organization();

create function public.create_technician_warehouse() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  insert into public.warehouses (org_id, kind, technician_id, name)
  values (new.org_id, 'technician', new.id, new.full_name);
  return new;
end;
$$;

create trigger technicians_create_warehouse after insert on public.technicians
for each row execute function public.create_technician_warehouse();
