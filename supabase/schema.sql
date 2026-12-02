-- Meeting Poll — database schema (Supabase / Postgres)
-- Run once in Supabase: Dashboard → SQL Editor → paste → Run.
--
-- Security model
--   * The public (anon) role gets NO direct table access. It can only call three
--     functions: submit_response, submit_suggestion, get_results.
--   * Names, emails and phone numbers are never readable by the public.
--   * get_results returns aggregate counts only, and only once an admin flips
--     results_public = true for the poll.
--   * Admins sign in by email link; their emails live in the admins table.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tables
create table if not exists polls (
  id              text primary key,                 -- e.g. 'la-psc-data-centers'
  title           text not null,
  status          text not null default 'open' check (status in ('open','closed')),
  results_public  boolean not null default false,
  created_at      timestamptz not null default now()
);

create table if not exists participants (
  id                         uuid primary key default gen_random_uuid(),
  poll_id                    text not null references polls(id),
  full_name                  text not null check (char_length(full_name) between 2 and 120),
  email                      text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone                      text check (phone is null or phone ~ '^[0-9]{10}$'),
  zip                        text check (zip is null or zip ~ '^[0-9]{5}$'),
  parish                     text check (parish is null or char_length(parish) <= 60),
  share_name_with_officials  boolean not null default false,
  future_polls_email         boolean not null default false,
  sms_consent                boolean not null default false,
  sms_consent_text           text,          -- exact wording they agreed to (TCPA record)
  ref_code                   text not null unique,
  referred_by                text,          -- ref_code of whoever shared the link
  source                     text check (source is null or char_length(source) <= 40),
  created_at                 timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create unique index if not exists participants_poll_email_uq
  on participants (poll_id, lower(email)) where email is not null;
create unique index if not exists participants_poll_phone_uq
  on participants (poll_id, phone) where phone is not null;

create table if not exists answers (
  participant_id  uuid not null references participants(id) on delete cascade,
  poll_id         text not null references polls(id),
  question_id     text not null check (char_length(question_id) <= 40),
  value           text not null check (char_length(value) <= 1000),
  primary key (participant_id, question_id, value)
);
create index if not exists answers_poll_q on answers (poll_id, question_id);

create table if not exists suggestions (
  id               uuid primary key default gen_random_uuid(),
  poll_id          text not null references polls(id),
  suggested_by     text,                   -- ref_code of the participant who suggested
  name             text not null check (char_length(name) between 2 and 120),
  email            text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone            text check (phone is null or phone ~ '^[0-9]{10}$'),
  note             text check (note is null or char_length(note) <= 300),
  created_at       timestamptz not null default now(),
  check (email is not null or phone is not null)
);

create table if not exists admins (
  email text primary key
);

-- ---------------------------------------------------------------- lock down
alter table polls        enable row level security;
alter table participants enable row level security;
alter table answers      enable row level security;
alter table suggestions  enable row level security;
alter table admins       enable row level security;

revoke all on polls, participants, answers, suggestions, admins from anon, authenticated;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- Admins (signed in) may read everything.
grant select on polls, participants, answers, suggestions to authenticated;
drop policy if exists admin_read_polls on polls;
create policy admin_read_polls on polls for select to authenticated using (is_admin());
drop policy if exists admin_read_participants on participants;
create policy admin_read_participants on participants for select to authenticated using (is_admin());
drop policy if exists admin_read_answers on answers;
create policy admin_read_answers on answers for select to authenticated using (is_admin());
drop policy if exists admin_read_suggestions on suggestions;
create policy admin_read_suggestions on suggestions for select to authenticated using (is_admin());

-- ---------------------------------------------------------------- helpers
create or replace function _digits(t text) returns text
language sql immutable as $$
  select nullif(right(regexp_replace(coalesce(t,''), '[^0-9]', '', 'g'), 10), '');
$$;

create or replace function _clean(t text, maxlen int) returns text
language sql immutable as $$
  select nullif(left(btrim(coalesce(t,'')), maxlen), '');
$$;

-- ---------------------------------------------------------------- public API
-- submit_response: one call stores the person, their answers and consents.
-- payload: { poll_id, full_name, email, phone, zip, parish,
--            share_name_with_officials, future_polls_email, sms_consent, sms_consent_text,
--            referred_by, source, website (honeypot, must be empty),
--            answers: { question_id: "value" | ["v1","v2"] } }
-- returns: { ok, ref_code } or { ok:false, error }
create or replace function submit_response(payload jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_poll   polls%rowtype;
  v_id     uuid;
  v_ref    text;
  v_email  text := lower(_clean(payload->>'email', 200));
  v_phone  text := _digits(payload->>'phone');
  v_name   text := _clean(payload->>'full_name', 120);
  v_ans    jsonb := coalesce(payload->'answers', '{}'::jsonb);
  k        text;
  v        jsonb;
  n_ans    int := 0;
begin
  if coalesce(payload->>'website','') <> '' then           -- bot honeypot
    return jsonb_build_object('ok', true, 'ref_code', 'thanks');
  end if;

  select * into v_poll from polls where id = payload->>'poll_id';
  if not found then return jsonb_build_object('ok', false, 'error', 'poll_not_found'); end if;
  if v_poll.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'poll_closed'); end if;
  if v_name is null or char_length(v_name) < 2 then return jsonb_build_object('ok', false, 'error', 'name_required'); end if;
  if v_email is null and v_phone is null then return jsonb_build_object('ok', false, 'error', 'contact_required'); end if;
  if v_phone is not null and char_length(v_phone) <> 10 then return jsonb_build_object('ok', false, 'error', 'phone_invalid'); end if;
  if jsonb_typeof(v_ans) <> 'object' then return jsonb_build_object('ok', false, 'error', 'answers_invalid'); end if;

  if exists (select 1 from participants p where p.poll_id = v_poll.id
             and ((v_email is not null and lower(p.email) = v_email)
               or (v_phone is not null and p.phone = v_phone))) then
    return jsonb_build_object('ok', false, 'error', 'already_responded');
  end if;

  v_ref := substr(replace(encode(gen_random_bytes(6), 'base64'), '/', '_'), 1, 8);
  v_ref := replace(v_ref, '+', '-');

  insert into participants (poll_id, full_name, email, phone, zip, parish,
      share_name_with_officials, future_polls_email, sms_consent, sms_consent_text,
      ref_code, referred_by, source)
  values (v_poll.id, v_name, v_email, v_phone,
      case when (payload->>'zip') ~ '^[0-9]{5}$' then payload->>'zip' end,
      _clean(payload->>'parish', 60),
      coalesce((payload->>'share_name_with_officials')::boolean, false),
      coalesce((payload->>'future_polls_email')::boolean, false) and v_email is not null,
      coalesce((payload->>'sms_consent')::boolean, false) and v_phone is not null,
      case when coalesce((payload->>'sms_consent')::boolean, false) and v_phone is not null
           then _clean(payload->>'sms_consent_text', 600) end,
      v_ref,
      case when exists (select 1 from participants where ref_code = payload->>'referred_by')
           then payload->>'referred_by' end,
      _clean(payload->>'source', 40))
  returning id into v_id;

  for k, v in select * from jsonb_each(v_ans) loop
    exit when n_ans >= 60;
    if char_length(k) > 40 then continue; end if;
    if jsonb_typeof(v) = 'array' then
      insert into answers (participant_id, poll_id, question_id, value)
        select v_id, v_poll.id, k, left(x, 1000)
        from (select distinct jsonb_array_elements_text(v) as x limit 10) s
        where btrim(x) <> ''
        on conflict do nothing;
    elsif jsonb_typeof(v) = 'string' and btrim(v #>> '{}') <> '' then
      insert into answers (participant_id, poll_id, question_id, value)
        values (v_id, v_poll.id, k, left(v #>> '{}', 1000))
        on conflict do nothing;
    end if;
    n_ans := n_ans + 1;
  end loop;

  return jsonb_build_object('ok', true, 'ref_code', v_ref);
end $$;

-- submit_suggestion: a participant suggests someone else to hear from.
create or replace function submit_suggestion(payload jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_by text := payload->>'suggested_by';
begin
  if not exists (select 1 from participants where ref_code = v_by and poll_id = payload->>'poll_id') then
    return jsonb_build_object('ok', false, 'error', 'unknown_participant');
  end if;
  if (select count(*) from suggestions where suggested_by = v_by) >= 10 then
    return jsonb_build_object('ok', false, 'error', 'limit_reached');
  end if;
  insert into suggestions (poll_id, suggested_by, name, email, phone, note)
  values (payload->>'poll_id', v_by, _clean(payload->>'name', 120),
          lower(_clean(payload->>'email', 200)), _digits(payload->>'phone'),
          _clean(payload->>'note', 300));
  return jsonb_build_object('ok', true);
exception when check_violation or not_null_violation then
  return jsonb_build_object('ok', false, 'error', 'invalid');
end $$;

-- get_results: aggregate counts only. Free-text answers are excluded.
-- Parishes with fewer than 5 respondents are grouped as "Other / small parishes".
create or replace function get_results(p_poll text, p_text_questions text[] default '{}')
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_poll polls%rowtype;
begin
  select * into v_poll from polls where id = p_poll;
  if not found then return jsonb_build_object('ok', false, 'error', 'poll_not_found'); end if;
  if not v_poll.results_public and not is_admin() then
    return jsonb_build_object('ok', false, 'error', 'results_not_public',
      'total', (select count(*) from participants where poll_id = p_poll));
  end if;
  return jsonb_build_object(
    'ok', true,
    'title', v_poll.title,
    'status', v_poll.status,
    'total', (select count(*) from participants where poll_id = p_poll),
    'via_referral', (select count(*) from participants where poll_id = p_poll and referred_by is not null),
    'questions', coalesce((
      select jsonb_object_agg(question_id, counts) from (
        select question_id, jsonb_object_agg(value, n) as counts from (
          select question_id, value, count(*) as n from answers
          where poll_id = p_poll and not (question_id = any(p_text_questions))
          group by question_id, value) a
        group by question_id) b), '{}'::jsonb),
    'parishes', coalesce((
      select jsonb_object_agg(parish, n) from (
        select case when cnt >= 5 then parish else 'Other / small parishes' end as parish, sum(cnt) as n
        from (select coalesce(parish, 'Not given') as parish, count(*) as cnt
              from participants where poll_id = p_poll group by 1) x
        group by 1) y), '{}'::jsonb),
    'updated_at', now()
  );
end $$;

-- admin_set_poll: open/close the poll and publish/hide results.
create or replace function admin_set_poll(p_poll text, p_status text, p_results_public boolean)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin() then return jsonb_build_object('ok', false, 'error', 'not_admin'); end if;
  update polls set status = p_status, results_public = p_results_public where id = p_poll;
  return jsonb_build_object('ok', found);
end $$;

revoke all on function submit_response(jsonb), submit_suggestion(jsonb),
  get_results(text, text[]), admin_set_poll(text, text, boolean), is_admin() from public;
grant execute on function submit_response(jsonb)          to anon, authenticated;
grant execute on function submit_suggestion(jsonb)        to anon, authenticated;
grant execute on function get_results(text, text[])       to anon, authenticated;
grant execute on function admin_set_poll(text, text, boolean) to authenticated;
grant execute on function is_admin()                       to authenticated;

-- ---------------------------------------------------------------- seed
-- Edit these two lines, then run.
insert into polls (id, title) values
  ('la-psc-data-centers', 'Louisiana data center power decisions: your view')
on conflict (id) do nothing;

insert into admins (email) values ('REPLACE_WITH_YOUR_EMAIL@example.com')
on conflict do nothing;
