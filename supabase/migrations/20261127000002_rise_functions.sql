-- RISE Rooftop: server functions.
-- Helpers live in the private rise schema. The rise_* functions in public are the
-- only things the website can call; each one checks its inputs and, for staff
-- tools, the caller's session.

-- Helpers ---------------------------------------------------------------------
create or replace function rise.cfg(p_k text) returns text
language sql stable set search_path = '' as $$ select v from rise.settings where k = p_k $$;

create or replace function rise.cfg_int(p_k text) returns int
language sql stable set search_path = '' as $$ select v::int from rise.settings where k = p_k $$;

create or replace function rise.hash(p text) returns text
language sql immutable set search_path = '' as $$ select encode(extensions.digest(p, 'sha256'), 'hex') $$;

create or replace function rise.ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$ select (extract(epoch from t) * 1000)::bigint $$;

create or replace function rise.bkk_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

create or replace function rise.bkk_min() returns int
language sql stable set search_path = '' as $$
  select (extract(hour from now() at time zone 'Asia/Bangkok') * 60 + extract(minute from now() at time zone 'Asia/Bangkok'))::int
$$;

-- 00:00 to 05:59 belongs to the night before
create or replace function rise.biz_day(t timestamptz) returns date
language sql stable set search_path = '' as $$ select ((t at time zone 'Asia/Bangkok') - interval '6 hours')::date $$;

create or replace function rise.fits(p_cap int, p_g int) returns boolean
language sql immutable set search_path = '' as $$ select p_cap >= p_g and p_cap - p_g <= greatest(2, ceil(p_g * 0.75)::int) $$;

create or replace function rise.dur_for(p_g int) returns int
language sql stable set search_path = '' as $$ select case when p_g >= rise.cfg_int('group_from') then 150 else 120 end $$;

create or replace function rise.deposit_for(p_g int) returns int
language sql stable set search_path = '' as $$
  select case when p_g >= rise.cfg_int('group_from') then rise.cfg_int('deposit') * p_g else rise.cfg_int('deposit') end
$$;

create or replace function rise.err(p_code text) returns jsonb
language sql immutable set search_path = '' as $$ select jsonb_build_object('ok', false, 'error', p_code) $$;

create or replace function rise.random_text(p_len int, p_alpha text) returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr(p_alpha, 1 + (get_byte(b, i) % length(p_alpha)), 1), '' order by i)
  from (select extensions.gen_random_bytes(p_len) b) x, generate_series(0, p_len - 1) i
$$;

create or replace function rise.new_pin() returns text
language plpgsql volatile set search_path = '' as $$
declare p text;
begin
  loop
    p := rise.random_text(4, '0123456789');
    exit when (select count(distinct c) from regexp_split_to_table(p, '') c) >= 3
      and position(p in '0123456789012') = 0 and position(p in '9876543210987') = 0;
  end loop;
  return p;
end $$;

create or replace function rise.session(p_token text) returns rise.sessions
language plpgsql volatile set search_path = '' as $$
declare s rise.sessions;
begin
  if p_token is null or length(p_token) <> 64 then return null; end if;
  select * into s from rise.sessions where token_hash = rise.hash(p_token) and expires_at > now();
  if not found then return null; end if;
  if s.last_seen < now() - interval '10 minutes' then
    update rise.sessions
       set last_seen = now(),
           expires_at = greatest(expires_at, now() + case when kind = 'manager' then interval '30 days' else interval '365 days' end)
     where token_hash = s.token_hash;
  end if;
  return s;
end $$;

create or replace function rise.need_manager(p_token text) returns uuid
language plpgsql volatile set search_path = '' as $$
declare s rise.sessions;
begin
  s := rise.session(p_token);
  if s.token_hash is null or s.kind <> 'manager' then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  return s.manager_id;
end $$;

create or replace function rise.need_device(p_token text) returns text
language plpgsql volatile set search_path = '' as $$
declare s rise.sessions;
begin
  s := rise.session(p_token);
  if s.token_hash is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  return s.kind;
end $$;

-- One timesheet row, in the shape the Google Sheet script expects
create or replace function rise.sheet_row(p_id uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  p rise.punches; s rise.staff; sh rise.shifts; k date;
  tin timestamp; tout timestamp; onsite int; paid int; sched int; late int;
begin
  select * into p from rise.punches where id = p_id;
  if not found then return null; end if;
  select * into s from rise.staff where id = p.staff_id;
  k := rise.biz_day(p.t_in);
  select * into sh from rise.shifts where staff_id = p.staff_id and day = k;
  tin := p.t_in at time zone 'Asia/Bangkok';
  tout := p.t_out at time zone 'Asia/Bangkok';
  if p.t_out is not null then
    onsite := round(extract(epoch from p.t_out - p.t_in) / 60)::int;
    paid := case when onsite > 300 then onsite - 60 else onsite end;
  end if;
  if sh.id is not null then
    sched := case when sh.end_min - sh.start_min > 300 then sh.end_min - sh.start_min - 60 else sh.end_min - sh.start_min end;
    late := greatest(0, round(extract(epoch from tin - k::timestamp) / 60)::int - sh.start_min);
  end if;
  return jsonb_build_object(
    'id', p.id,
    'week', k - (extract(isodow from k)::int - 1),
    'date', k,
    'staff', s.name,
    'role', case s.role when 'dj' then 'DJ' else initcap(s.role) end,
    'clockIn', to_char(tin, 'HH24:MI'),
    'clockOut', coalesce(to_char(tout, 'HH24:MI'), ''),
    'onsite', case when onsite is null then to_jsonb(''::text) else to_jsonb(round(onsite / 60.0, 2)) end,
    'breakMin', case when onsite > 300 then 60 else 0 end,
    'paid', case when paid is null then to_jsonb(''::text) else to_jsonb(round(paid / 60.0, 2)) end,
    'scheduled', coalesce(round(sched / 60.0, 2), 0),
    'late', case when sh.id is null then to_jsonb(''::text) else to_jsonb(late) end,
    'notes', concat_ws('; ', nullif(p.note, ''),
                       case when sh.id is null then 'Not on rota' end,
                       case when p.t_out is null and now() - p.t_in >= interval '16 hours' then 'No clock-out' end)
  );
end $$;

-- Every clock-in, clock-out and fix goes to the Google Sheet from the server,
-- so the sheet key never appears in the website code.
create or replace function rise.punch_to_sheet() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u text := rise.cfg('sheet_url');
begin
  if coalesce(u, '') <> '' then
    perform net.http_post(
      url := u,
      body := jsonb_build_object('key', rise.cfg('sheet_key'), 'rows', jsonb_build_array(rise.sheet_row(new.id))),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 20000);
  end if;
  return new;
end $$;

drop trigger if exists punches_sheet on rise.punches;
create trigger punches_sheet after insert or update on rise.punches
for each row execute function rise.punch_to_sheet();

-- Guests ------------------------------------------------------------------------
create or replace function public.rise_availability(p_from date default null, p_days int default 14)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare d0 date := coalesce(p_from, rise.bkk_today()); n int := least(greatest(coalesce(p_days, 14), 1), 31);
begin
  update rise.bookings set status = 'expired' where status = 'held' and hold_until < now();
  return jsonb_build_object(
    'mode', rise.cfg('payment_mode'),
    'now', rise.ms(now()),
    'tables', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'shape', shape, 'cap', cap, 'x', x, 'y', y) order by sort), '[]'::jsonb)
                 from rise.dining_tables where active),
    'busy', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 't', table_id, 's', start_min, 'm', dur_min)), '[]'::jsonb)
               from rise.bookings where day between d0 and d0 + n - 1 and status in ('test', 'held', 'confirmed'))
  );
end $$;

create or replace function public.rise_book(
  p_day date, p_start int, p_guests int, p_table text,
  p_name text, p_phone text, p_email text, p_notes text default '', p_lang text default 'en'
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_mode text := rise.cfg('payment_mode');
  v_today date := rise.bkk_today();
  v_open int := rise.cfg_int('open_min');
  v_last int := rise.cfg_int('last_min');
  v_tb rise.dining_tables;
  v_digits text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_dur int; v_dep int; v_ref text; v_status text;
begin
  if v_mode not in ('preview', 'request') then return rise.err('closed'); end if;
  p_name := btrim(coalesce(p_name, ''));
  p_email := btrim(coalesce(p_email, ''));
  p_notes := left(btrim(coalesce(p_notes, '')), 300);
  if length(p_name) < 1 or length(p_name) > 80 then return rise.err('name'); end if;
  if length(v_digits) < 8 or length(p_phone) > 40 then return rise.err('phone'); end if;
  if length(p_email) > 120 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then return rise.err('email'); end if;
  if p_day is null or p_day < v_today or p_day > v_today + 13 then return rise.err('day'); end if;
  if p_start is null or p_start < v_open or p_start > v_last or (p_start - v_open) % 30 <> 0 then return rise.err('time'); end if;
  if p_day = v_today and p_start < rise.bkk_min() + 30 then return rise.err('time'); end if;
  if p_guests is null or p_guests < 1 or p_guests > rise.cfg_int('max_guests') then return rise.err('guests'); end if;
  select * into v_tb from rise.dining_tables where id = p_table and active;
  if not found or not rise.fits(v_tb.cap, p_guests) then return rise.err('table'); end if;

  -- Basic abuse limits until deposits are switched on
  if (select count(*) from rise.bookings b
       where b.day = p_day and b.status in ('test', 'held', 'confirmed')
         and regexp_replace(b.phone, '[^0-9]', '', 'g') = v_digits) >= 3 then
    return rise.err('limit');
  end if;
  if (select count(*) from rise.bookings b where b.created_by = 'guest' and b.created_at > now() - interval '10 minutes') >= 25 then
    return rise.err('busy');
  end if;

  update rise.bookings set status = 'expired' where status = 'held' and hold_until < now();
  v_dur := rise.dur_for(p_guests);
  v_dep := rise.deposit_for(p_guests);
  v_status := case v_mode when 'preview' then 'test' else 'confirmed' end;
  loop
    v_ref := 'RISE-' || rise.random_text(5, '23456789ABCDEFGHJKLMNPQRSTUVWXYZ');
    exit when not exists (select 1 from rise.bookings where ref = v_ref);
  end loop;
  begin
    insert into rise.bookings (ref, day, start_min, dur_min, table_id, guests, name, phone, email, notes, source, status, deposit, deposit_status, lang)
    values (v_ref, p_day, p_start, v_dur, p_table, p_guests, p_name, btrim(p_phone), p_email, p_notes, 'online', v_status,
            case when v_mode = 'preview' then v_dep else 0 end, 'none', case when p_lang = 'th' then 'th' else 'en' end);
  exception when exclusion_violation then
    return rise.err('taken');
  end;
  return jsonb_build_object('ok', true, 'ref', v_ref, 'status', v_status, 'mode', v_mode, 'dur', v_dur,
                            'deposit', case when v_mode = 'preview' then v_dep else 0 end);
end $$;

-- Manager sign-in ------------------------------------------------------------------
create or replace function public.rise_login(p_email text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare m rise.managers; v_tok text;
begin
  select * into m from rise.managers where lower(email) = lower(btrim(coalesce(p_email, '')));
  if not found then
    perform extensions.crypt(coalesce(p_password, ''), extensions.gen_salt('bf', 10));   -- same work either way
    return rise.err('bad');
  end if;
  if m.locked_until > now() then return rise.err('locked'); end if;
  if m.pass_hash <> extensions.crypt(coalesce(p_password, ''), m.pass_hash) then
    update rise.managers
       set failed = case when failed + 1 >= 8 then 0 else failed + 1 end,
           locked_until = case when failed + 1 >= 8 then now() + interval '15 minutes' else locked_until end
     where id = m.id;
    return rise.err('bad');
  end if;
  update rise.managers set failed = 0, locked_until = null where id = m.id;
  delete from rise.sessions where expires_at < now();
  v_tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into rise.sessions (token_hash, kind, manager_id, expires_at) values (rise.hash(v_tok), 'manager', m.id, now() + interval '30 days');
  return jsonb_build_object('ok', true, 'token', v_tok, 'kind', 'manager', 'name', m.name, 'email', m.email, 'mustChange', m.must_change);
end $$;

create or replace function public.rise_logout(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from rise.sessions where token_hash = rise.hash(coalesce(p_token, ''));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rise_me(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s rise.sessions; m rise.managers;
begin
  s := rise.session(p_token);
  if s.token_hash is null then return rise.err('auth'); end if;
  if s.kind = 'kiosk' then return jsonb_build_object('ok', true, 'kind', 'kiosk'); end if;
  select * into m from rise.managers where id = s.manager_id;
  return jsonb_build_object('ok', true, 'kind', 'manager', 'name', m.name, 'email', m.email, 'mustChange', m.must_change,
                            'mode', rise.cfg('payment_mode'), 'sheet', coalesce(rise.cfg('sheet_url'), '') <> '');
end $$;

create or replace function public.rise_password(p_token text, p_old text, p_new text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid := rise.need_manager(p_token); m rise.managers;
begin
  select * into m from rise.managers where id = v_id;
  if m.pass_hash <> extensions.crypt(coalesce(p_old, ''), m.pass_hash) then return rise.err('old'); end if;
  if length(coalesce(p_new, '')) < 8 then return rise.err('short'); end if;
  update rise.managers set pass_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), must_change = false where id = v_id;
  delete from rise.sessions where manager_id = v_id and token_hash <> rise.hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- Turns a device into the clock-in tablet (clock-in only, stays signed in for a year)
create or replace function public.rise_kiosk(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_tok text;
begin
  perform rise.need_manager(p_token);
  v_tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into rise.sessions (token_hash, kind, expires_at) values (rise.hash(v_tok), 'kiosk', now() + interval '365 days');
  return jsonb_build_object('ok', true, 'token', v_tok, 'kind', 'kiosk');
end $$;

create or replace function public.rise_managers(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := rise.need_manager(p_token);
begin
  return jsonb_build_object('ok', true, 'me', v_me, 'managers',
    (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'name', name, 'pending', must_change) order by created_at), '[]'::jsonb) from rise.managers),
    'kiosks', (select count(*) from rise.sessions where kind = 'kiosk' and expires_at > now()));
end $$;

-- Adds a manager login, or resets the password if the email already exists. Returns a one-time password.
create or replace function public.rise_manager_add(p_token text, p_email text, p_name text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_pw text := rise.random_text(10, 'abcdefghjkmnpqrstuvwxyz23456789'); v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform rise.need_manager(p_token);
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then return rise.err('email'); end if;
  insert into rise.managers (email, name, pass_hash, must_change)
  values (v_email, left(btrim(coalesce(p_name, '')), 60), extensions.crypt(v_pw, extensions.gen_salt('bf', 10)), true)
  on conflict ((lower(email))) do update
     set pass_hash = excluded.pass_hash, must_change = true, failed = 0, locked_until = null,
         name = case when excluded.name <> '' then excluded.name else rise.managers.name end;
  delete from rise.sessions s using rise.managers m where s.manager_id = m.id and lower(m.email) = v_email;
  return jsonb_build_object('ok', true, 'email', v_email, 'password', v_pw);
end $$;

create or replace function public.rise_manager_remove(p_token text, p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := rise.need_manager(p_token);
begin
  if p_id = v_me then return rise.err('self'); end if;
  delete from rise.managers where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Signs out every clock-in tablet (if one is lost or stolen)
create or replace function public.rise_kiosk_reset(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform rise.need_manager(p_token);
  delete from rise.sessions where kind = 'kiosk';
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rise_set_mode(p_token text, p_mode text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform rise.need_manager(p_token);
  if p_mode not in ('preview', 'request') then return rise.err('mode'); end if;
  if p_mode = 'request' and rise.cfg('payment_mode') = 'preview' then
    delete from rise.bookings where status = 'test';      -- start live with a clean book
  end if;
  update rise.settings set v = p_mode where k = 'payment_mode';
  return jsonb_build_object('ok', true, 'mode', p_mode);
end $$;

-- Staff data for the manager tools -----------------------------------------------------
create or replace function public.rise_staff_data(p_token text, p_from date, p_to date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_from timestamptz; v_to timestamptz;
begin
  perform rise.need_manager(p_token);
  if p_to < p_from or p_to - p_from > 120 then return rise.err('range'); end if;
  v_from := (p_from - 1)::timestamp at time zone 'Asia/Bangkok';
  v_to := (p_to + 2)::timestamp at time zone 'Asia/Bangkok';
  return jsonb_build_object(
    'ok', true,
    'sheet', coalesce(rise.cfg('sheet_url'), '') <> '',
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'tables', to_jsonb(tables), 'active', active, 'hasPin', pin_hash is not null) order by name), '[]'::jsonb) from rise.staff),
    'shifts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'staff', staff_id, 'date', day, 's', start_min, 'e', end_min, 'role', role)), '[]'::jsonb)
                 from rise.shifts where day between p_from and p_to),
    'punches', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'staff', staff_id, 'in', rise.ms(t_in), 'out', rise.ms(t_out), 'note', note)), '[]'::jsonb)
                  from rise.punches where t_in >= v_from and t_in < v_to)
  );
end $$;

-- What the clock-in tablet needs: names, tonight's rota and who is on now
create or replace function public.rise_clock_board(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_day date := rise.biz_day(now());
begin
  perform rise.need_device(p_token);
  return jsonb_build_object(
    'ok', true,
    'sheet', coalesce(rise.cfg('sheet_url'), '') <> '',
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'tables', to_jsonb(tables), 'hasPin', pin_hash is not null) order by name), '[]'::jsonb) from rise.staff where active),
    'shifts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'staff', staff_id, 'date', day, 's', start_min, 'e', end_min, 'role', role)), '[]'::jsonb)
                 from rise.shifts where day = v_day),
    'punches', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'staff', staff_id, 'in', rise.ms(t_in), 'out', null, 'note', '')), '[]'::jsonb)
                  from rise.punches where t_out is null and t_in > now() - interval '16 hours')
  );
end $$;

create or replace function public.rise_clock_punch(p_token text, p_staff uuid, p_pin text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s rise.staff; p rise.punches; v_left int;
begin
  perform rise.need_device(p_token);
  select * into s from rise.staff where id = p_staff and active for update;
  if not found then return rise.err('staff'); end if;
  if s.pin_hash is null then return rise.err('nopin'); end if;
  if s.pin_locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked', 'until', rise.ms(s.pin_locked_until));
  end if;
  if s.pin_hash <> extensions.crypt(coalesce(p_pin, ''), s.pin_hash) then
    v_left := 5 - (s.failed_pins + 1);
    update rise.staff
       set failed_pins = case when v_left <= 0 then 0 else failed_pins + 1 end,
           pin_locked_until = case when v_left <= 0 then now() + interval '5 minutes' else pin_locked_until end
     where id = s.id;
    if v_left <= 0 then return jsonb_build_object('ok', false, 'error', 'locked', 'until', rise.ms(now() + interval '5 minutes')); end if;
    return jsonb_build_object('ok', false, 'error', 'pin', 'left', v_left);
  end if;
  update rise.staff set failed_pins = 0, pin_locked_until = null where id = s.id;

  select * into p from rise.punches
   where staff_id = s.id and t_out is null and t_in > now() - interval '16 hours'
   order by t_in desc limit 1 for update;
  if found then
    if now() - p.t_in < interval '2 minutes' then
      return jsonb_build_object('ok', false, 'error', 'just', 'in', rise.ms(p.t_in));
    end if;
    update rise.punches set t_out = now(), updated_at = now() where id = p.id;
    return jsonb_build_object('ok', true, 'action', 'out', 'id', p.id, 'in', rise.ms(p.t_in), 'out', rise.ms(now()), 'name', s.name);
  end if;
  insert into rise.punches (staff_id, t_in) values (s.id, now()) returning * into p;
  return jsonb_build_object('ok', true, 'action', 'in', 'id', p.id, 'in', rise.ms(p.t_in), 'name', s.name);
end $$;

-- Rota ------------------------------------------------------------------------------
create or replace function public.rise_shift_save(p_token text, p_staff uuid, p_day date, p_start int, p_end int, p_orig uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s rise.staff;
begin
  perform rise.need_manager(p_token);
  select * into s from rise.staff where id = p_staff and active;
  if not found then return rise.err('staff'); end if;
  if p_start is null or p_end is null or p_start < 0 or p_start > 1439 or p_end <= p_start or p_end > p_start + 1440 then return rise.err('time'); end if;
  delete from rise.shifts where day = p_day and staff_id in (p_staff, coalesce(p_orig, p_staff));
  insert into rise.shifts (staff_id, day, start_min, end_min, role) values (p_staff, p_day, p_start, p_end, s.role);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rise_shift_delete(p_token text, p_staff uuid, p_day date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform rise.need_manager(p_token);
  delete from rise.shifts where staff_id = p_staff and day = p_day;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rise_rota_copy(p_token text, p_week date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  perform rise.need_manager(p_token);
  if not exists (select 1 from rise.shifts where day between p_week - 7 and p_week - 1) then return rise.err('empty'); end if;
  delete from rise.shifts where day between p_week and p_week + 6;
  insert into rise.shifts (staff_id, day, start_min, end_min, role)
  select sh.staff_id, sh.day + 7, sh.start_min, sh.end_min, st.role
    from rise.shifts sh join rise.staff st on st.id = sh.staff_id and st.active
   where sh.day between p_week - 7 and p_week - 1;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'n', v_n);
end $$;

-- Hours: manager adds or fixes a clock-in / clock-out
create or replace function public.rise_punch_save(p_token text, p_id uuid, p_staff uuid, p_in bigint, p_out bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_in timestamptz := to_timestamp(p_in / 1000.0); v_out timestamptz := case when p_out is null then null else to_timestamp(p_out / 1000.0) end;
begin
  perform rise.need_manager(p_token);
  if v_in > now() + interval '5 minutes' then return rise.err('future'); end if;
  if v_out is not null and (v_out <= v_in or v_out - v_in > interval '24 hours') then return rise.err('time'); end if;
  if p_id is null then
    if not exists (select 1 from rise.staff where id = p_staff) then return rise.err('staff'); end if;
    insert into rise.punches (staff_id, t_in, t_out, note) values (p_staff, v_in, v_out, 'Added by manager');
  else
    update rise.punches set t_in = v_in, t_out = v_out, note = 'Edited by manager', updated_at = now() where id = p_id;
    if not found then return rise.err('missing'); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Team ------------------------------------------------------------------------------
create or replace function public.rise_staff_save(p_token text, p_id uuid, p_name text, p_role text, p_tables text[] default '{}', p_active boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_tables text[];
begin
  perform rise.need_manager(p_token);
  p_name := btrim(coalesce(p_name, ''));
  if length(p_name) < 1 or length(p_name) > 40 then return rise.err('name'); end if;
  if p_role not in ('manager', 'bar', 'floor', 'host', 'kitchen', 'dj') then return rise.err('role'); end if;
  select coalesce(array_agg(t.id order by t.sort), '{}') into v_tables from rise.dining_tables t where t.id = any (coalesce(p_tables, '{}'));
  if p_id is null then
    insert into rise.staff (name, role, tables, active) values (p_name, p_role, v_tables, coalesce(p_active, true)) returning id into v_id;
  else
    update rise.staff set name = p_name, role = p_role, tables = v_tables, active = coalesce(p_active, true) where id = p_id returning id into v_id;
    if v_id is null then return rise.err('missing'); end if;
    update rise.shifts set role = p_role where staff_id = v_id and day >= rise.bkk_today();
    if not coalesce(p_active, true) then delete from rise.shifts where staff_id = v_id and day >= rise.bkk_today(); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- New random PIN for a staff member, shown once to the manager
create or replace function public.rise_staff_pin(p_token text, p_staff uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_pin text := rise.new_pin();
begin
  perform rise.need_manager(p_token);
  update rise.staff set pin_hash = extensions.crypt(v_pin, extensions.gen_salt('bf', 8)), failed_pins = 0, pin_locked_until = null where id = p_staff;
  if not found then return rise.err('missing'); end if;
  return jsonb_build_object('ok', true, 'pin', v_pin);
end $$;

-- Bookings for staff ------------------------------------------------------------------
create or replace function public.rise_bookings(p_token text, p_day date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform rise.need_manager(p_token);
  update rise.bookings set status = 'expired' where status = 'held' and hold_until < now();
  return jsonb_build_object('ok', true, 'mode', rise.cfg('payment_mode'), 'bookings',
    (select coalesce(jsonb_agg(jsonb_build_object(
        'ref', ref, 'table', table_id, 'start', start_min, 'dur', dur_min, 'guests', guests, 'name', name,
        'phone', phone, 'email', email, 'notes', notes, 'source', source, 'status', status,
        'deposit', case when deposit_status = 'paid' or status = 'test' then deposit else 0 end,
        'depositStatus', deposit_status, 'by', created_by, 'created', rise.ms(created_at)) order by start_min), '[]'::jsonb)
       from rise.bookings where day = p_day and status in ('test', 'held', 'confirmed')));
end $$;

create or replace function public.rise_booking_add(
  p_token text, p_day date, p_start int, p_guests int, p_table text,
  p_name text, p_phone text default '', p_notes text default '', p_source text default 'phone'
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_mid uuid := rise.need_manager(p_token); v_tb rise.dining_tables; v_ref text; v_who text;
begin
  p_name := btrim(coalesce(p_name, ''));
  if length(p_name) < 1 or length(p_name) > 80 then return rise.err('name'); end if;
  if p_source not in ('phone', 'walkin') then return rise.err('source'); end if;
  if p_day is null or p_day < rise.bkk_today() - 1 or p_day > rise.bkk_today() + 90 then return rise.err('day'); end if;
  if p_start is null or p_start < rise.cfg_int('open_min') or p_start > rise.cfg_int('close_min') - 30 or p_start % 15 <> 0 then return rise.err('time'); end if;
  if p_guests is null or p_guests < 1 or p_guests > 40 then return rise.err('guests'); end if;
  select * into v_tb from rise.dining_tables where id = p_table and active;
  if not found or v_tb.cap < p_guests then return rise.err('table'); end if;
  select coalesce(nullif(name, ''), email) into v_who from rise.managers where id = v_mid;
  loop
    v_ref := 'RISE-' || rise.random_text(5, '23456789ABCDEFGHJKLMNPQRSTUVWXYZ');
    exit when not exists (select 1 from rise.bookings where ref = v_ref);
  end loop;
  begin
    insert into rise.bookings (ref, day, start_min, dur_min, table_id, guests, name, phone, notes, source, status, created_by)
    values (v_ref, p_day, p_start, rise.dur_for(p_guests), p_table, p_guests, p_name, left(btrim(coalesce(p_phone, '')), 40),
            left(btrim(coalesce(p_notes, '')), 300), p_source, 'confirmed', 'staff: ' || coalesce(v_who, ''));
  exception when exclusion_violation then
    return rise.err('taken');
  end;
  return jsonb_build_object('ok', true, 'ref', v_ref);
end $$;

create or replace function public.rise_booking_cancel(p_token text, p_ref text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform rise.need_manager(p_token);
  update rise.bookings set status = 'cancelled' where ref = p_ref and status in ('test', 'held', 'confirmed');
  if not found then return rise.err('missing'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Sends a whole week to the Google Sheet again (e.g. after rota changes)
create or replace function public.rise_sheet_send(p_token text, p_week date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u text := rise.cfg('sheet_url'); v_rows jsonb;
begin
  perform rise.need_manager(p_token);
  if coalesce(u, '') = '' then return rise.err('nosheet'); end if;
  select coalesce(jsonb_agg(rise.sheet_row(id) order by t_in), '[]'::jsonb) into v_rows
    from rise.punches where rise.biz_day(t_in) between p_week and p_week + 6;
  perform net.http_post(url := u, body := jsonb_build_object('key', rise.cfg('sheet_key'), 'rows', v_rows),
                        headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 30000);
  return jsonb_build_object('ok', true, 'n', jsonb_array_length(v_rows));
end $$;

-- Permissions: helpers are private; only the rise_* functions are callable from the site.
revoke all on all functions in schema rise from public, anon, authenticated;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'rise\_%' loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated, service_role', f.sig);
  end loop;
end $$;
