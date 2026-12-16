-- Paste into Supabase -> SQL Editor. Run ONCE, BEFORE starting the app.
-- No anonymous client is allowed to read invoices or rate-limit data.
--
-- RLS is enabled WITHOUT policies on purpose: combined with REVOKE from
-- anon/authenticated, every browser JWT path is denied. The Next.js server
-- uses the service role key only. Do not add a anon/authenticated policy
-- unless you also redesign ownership checks.
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  owner_hash text not null,
  invoice_data jsonb not null,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists invoices_owner_created_idx on public.invoices (owner_hash, created_at desc);
alter table public.invoices enable row level security;
revoke all on table public.invoices from anon, authenticated;

create table if not exists public.rate_limits (
  limiter_key text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (limiter_key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from anon, authenticated;

-- Atomic, race-safe limit. This function may only be executed using SERVICE_ROLE.
create or replace function public.consume_rate_limit(p_key text, p_window_seconds integer, p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare allowed_count integer;
begin
  if p_key is null or length(p_key) > 150 or p_window_seconds not in (60,3600,86400) or p_limit < 1 or p_limit > 1000 then
    return false;
  end if;
  insert into public.rate_limits(limiter_key,window_start,request_count)
  values (p_key, date_bin(make_interval(secs => p_window_seconds), now(), timestamp with time zone '2000-01-01'), 1)
  on conflict(limiter_key,window_start) do update
    set request_count=public.rate_limits.request_count+1
    where public.rate_limits.request_count < p_limit
  returning request_count into allowed_count;
  return allowed_count is not null;
end;$$;
revoke all on function public.consume_rate_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.consume_rate_limit(text,integer,integer) to service_role;

-- Optional periodic manual maintenance (Supabase SQL Editor):
-- delete from public.rate_limits where window_start < now() - interval '3 days';
-- delete from public.invoices where created_at < now() - interval '90 days';
-- Only run invoice deletion if that retention policy is appropriate.
