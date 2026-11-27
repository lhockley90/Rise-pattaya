-- RISE Rooftop: bookings, staff, rota, clock-in and hours.
-- Tables live in the private "rise" schema (not exposed by the API).
-- The website only reaches them through the checked rise_* functions in public.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_net with schema extensions;

create schema if not exists rise;
revoke all on schema rise from public, anon, authenticated;

-- Settings ------------------------------------------------------------------
create table rise.settings (k text primary key, v text not null default '');
insert into rise.settings (k, v) values
  ('payment_mode', 'preview'),   -- preview: test bookings | request: real bookings, no deposit | deposit: Stripe (later)
  ('open_min', '960'),           -- 16:00
  ('close_min', '1470'),         -- 00:30
  ('last_min', '1290'),          -- last online booking 21:30
  ('max_guests', '14'),
  ('deposit', '500'),
  ('group_from', '7'),
  ('sheet_url', ''),
  ('sheet_key', '');

-- Floor plan ----------------------------------------------------------------
create table rise.dining_tables (
  id text primary key,
  shape text not null check (shape in ('round', 'square', 'booth', 'lounge', 'long')),
  cap int not null check (cap between 1 and 40),
  x int not null,
  y int not null,
  sort int not null default 0,
  active boolean not null default true
);
insert into rise.dining_tables (id, shape, cap, x, y, sort)
select 'T' || i, 'round', 2, 110 + (i - 1) * 130, 85, i from generate_series(1, 6) i
union all
select 'D' || i, 'square', 4, 270 + ((i - 1) % 3) * 140, case when i <= 3 then 235 else 370 end, 10 + i from generate_series(1, 6) i
union all
select 'S' || i, 'booth', 6, 255 + (i - 1) * 150, 515, 20 + i from generate_series(1, 3) i
union all select 'L1', 'lounge', 8, 700, 330, 30
union all select 'G1', 'long', 14, 95, 385, 31;

-- Bookings ------------------------------------------------------------------
create table rise.bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  day date not null,
  start_min int not null check (start_min between 0 and 1500),
  dur_min int not null check (dur_min between 15 and 480),
  table_id text not null references rise.dining_tables (id),
  guests int not null check (guests between 1 and 40),
  name text not null,
  phone text not null default '',
  email text not null default '',
  notes text not null default '',
  source text not null check (source in ('online', 'phone', 'walkin')),
  status text not null check (status in ('test', 'held', 'confirmed', 'cancelled', 'expired')),
  deposit int not null default 0,
  deposit_status text not null default 'none' check (deposit_status in ('none', 'pending', 'paid', 'refunded')),
  hold_until timestamptz,
  stripe_session text,
  lang text not null default 'en',
  created_by text not null default 'guest',
  created_at timestamptz not null default now(),
  -- one table can never hold two live bookings that overlap
  constraint bookings_no_overlap exclude using gist (
    table_id with =, day with =, int4range(start_min, start_min + dur_min) with &&
  ) where (status in ('test', 'held', 'confirmed'))
);
create index bookings_day on rise.bookings (day);
create index bookings_created on rise.bookings (created_at);

-- Staff, managers, sessions ---------------------------------------------------
create table rise.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 40),
  role text not null check (role in ('manager', 'bar', 'floor', 'host', 'kitchen', 'dj')),
  tables text[] not null default '{}',
  pin_hash text,
  failed_pins int not null default 0,
  pin_locked_until timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table rise.managers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null default '',
  pass_hash text not null,
  must_change boolean not null default true,
  failed int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create unique index managers_email on rise.managers (lower(email));

create table rise.sessions (
  token_hash text primary key,
  kind text not null check (kind in ('manager', 'kiosk')),
  manager_id uuid references rise.managers (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

-- Rota and clock-in -----------------------------------------------------------
create table rise.shifts (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references rise.staff (id) on delete cascade,
  day date not null,
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null,
  role text not null,
  check (end_min > start_min and end_min <= start_min + 1440),
  unique (staff_id, day)
);
create index shifts_day on rise.shifts (day);

create table rise.punches (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references rise.staff (id) on delete restrict,
  t_in timestamptz not null,
  t_out timestamptz,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (t_out is null or t_out > t_in)
);
create index punches_staff_in on rise.punches (staff_id, t_in);
create index punches_in on rise.punches (t_in);

-- Defence in depth: RLS on, no policies. Only the owner (via the functions) gets in.
alter table rise.settings enable row level security;
alter table rise.dining_tables enable row level security;
alter table rise.bookings enable row level security;
alter table rise.staff enable row level security;
alter table rise.managers enable row level security;
alter table rise.sessions enable row level security;
alter table rise.shifts enable row level security;
alter table rise.punches enable row level security;
