-- FIRM-007. Neither the lead queue nor the writer registry is a Data API table.
-- A database owner provisions only SHA-256 fingerprints of random server keys.
-- With no writer, this migration accepts no submissions.
create schema firm_intake;
revoke all on schema firm_intake from public, anon, authenticated, service_role;

create table firm_intake.writers (
  environment text primary key check (environment in ('production', 'preview')),
  fingerprint bytea not null unique check (octet_length(fingerprint) = 32)
);
create table firm_intake.inquiries (
  received_at timestamptz not null default clock_timestamp(),
  environment text not null check (environment in ('production', 'preview')),
  request_id uuid not null,
  status text not null default 'new' check (status in ('new','reviewing','responded','closed')),
  reply_email text not null check (length(reply_email) between 5 and 254 and reply_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  company text not null check (length(btrim(company)) between 1 and 100),
  interest text not null,
  offer text not null,
  scope text not null check (length(btrim(scope)) between 1 and 220),
  area text not null check (length(btrim(area)) between 1 and 140),
  contact_route text not null check (length(contact_route) <= 220),
  source_bucket text not null check (source_bucket ~ '^[a-f0-9]{64}$'),
  primary key (environment, request_id),
  check ((interest = 'listing' and offer in ('basic','featured'))
      or (interest = 'coverage' and offer in ('campaign','monthly','pilot'))
      or (interest = 'partnership' and offer = 'partnership'))
);
create index firm_intake_queue on firm_intake.inquiries (environment,status,received_at desc);
create index firm_intake_throttle on firm_intake.inquiries (environment,source_bucket,received_at desc);
alter table firm_intake.writers enable row level security;
alter table firm_intake.inquiries enable row level security;
revoke all on all tables in schema firm_intake from public, anon, authenticated, service_role;

-- This function runs only behind the public invoker below. It can never return
-- contact data. The request header, not the payload, identifies the writer.
create function firm_intake.accept(p_id uuid, p_source text, p_lead jsonb)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  token text := current_setting('request.headers',true)::jsonb ->> 'x-firm-intake';
  env text;
  existing firm_intake.inquiries%rowtype;
begin
  if token is null or length(token) <> 64 then return 'unavailable'; end if;
  select environment into env from firm_intake.writers
    where fingerprint = pg_catalog.sha256(pg_catalog.convert_to(token,'UTF8'));
  if env is null then return 'unavailable'; end if;
  if p_id is null or p_source is null or p_source !~ '^[a-f0-9]{64}$'
    or p_lead is null or jsonb_typeof(p_lead) <> 'object' then return 'invalid'; end if;
  if not (p_lead ?& array['email','company','interest','offer','scope','area','route'])
    or exists (select 1 from jsonb_each(p_lead) where jsonb_typeof(value) <> 'string'
      or key not in ('email','company','interest','offer','scope','area','route')) then
    return 'invalid';
  end if;
  -- Serialize retries separately from the short-window per-source capacity check.
  perform pg_advisory_xact_lock(76193,hashtext(env || p_id::text));
  select * into existing from firm_intake.inquiries where environment=env and request_id=p_id;
  if found then
    if (existing.reply_email,existing.company,existing.interest,existing.offer,existing.scope,existing.area,existing.contact_route)
      is distinct from (p_lead->>'email',p_lead->>'company',p_lead->>'interest',p_lead->>'offer',p_lead->>'scope',p_lead->>'area',p_lead->>'route')
    then return 'conflict'; end if;
    return 'received';
  end if;
  perform pg_advisory_xact_lock(76194,hashtext(env || p_source));
  if (select count(*) from firm_intake.inquiries where environment=env and source_bucket=p_source
      and received_at > now() - interval '15 minutes') >= 5 then return 'limited'; end if;
  insert into firm_intake.inquiries(environment,request_id,source_bucket,reply_email,company,interest,offer,scope,area,contact_route)
    values (env,p_id,p_source,p_lead->>'email',p_lead->>'company',p_lead->>'interest',p_lead->>'offer',
      p_lead->>'scope',p_lead->>'area',p_lead->>'route');
  return 'received';
exception when check_violation or not_null_violation then
  return 'invalid';
end;
$$;
revoke all on function firm_intake.accept(uuid,text,jsonb) from public,anon,authenticated,service_role;

create function public.submit_firm_inquiry(p_id uuid, p_source text, p_lead jsonb)
returns text language sql security invoker set search_path = ''
as $$select firm_intake.accept(p_id,p_source,p_lead)$$;
revoke all on function public.submit_firm_inquiry(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant usage on schema firm_intake to anon;
grant execute on function firm_intake.accept(uuid,text,jsonb) to anon;
grant execute on function public.submit_firm_inquiry(uuid,text,jsonb) to anon;
