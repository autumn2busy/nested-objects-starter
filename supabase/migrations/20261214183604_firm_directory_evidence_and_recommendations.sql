-- Public editorial recommendations and dated source records for firm profiles.
-- Keep the existing firms RLS policies, grants, ratings and publication state.
alter table public.firms
  add column if not exists recommendation_status text not null default 'not_reviewed',
  add column if not exists recommendation_note text,
  add column if not exists recommendation_reviewed_at timestamptz,
  add column if not exists directory_evidence jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.firms'::regclass and conname = 'firms_recommendation_status_check') then
    alter table public.firms add constraint firms_recommendation_status_check
      check (recommendation_status in ('not_reviewed', 'recommended', 'not_recommended'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.firms'::regclass and conname = 'firms_recommendation_review_check') then
    alter table public.firms add constraint firms_recommendation_review_check check (
      (recommendation_status = 'not_reviewed' and recommendation_note is null and recommendation_reviewed_at is null)
      or
      (recommendation_status in ('recommended', 'not_recommended')
        and recommendation_note is not null
        and char_length(btrim(recommendation_note)) between 1 and 800
        and recommendation_reviewed_at is not null)
    );
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.firms'::regclass and conname = 'firms_directory_evidence_object_check') then
    alter table public.firms add constraint firms_directory_evidence_object_check
      check (jsonb_typeof(directory_evidence) = 'object' and octet_length(directory_evidence::text) <= 262144);
  end if;
end
$$;

comment on column public.firms.recommendation_status is
  'Nested Objects editorial recommendation, independent of contractor ratings and vendor verification. not_reviewed is not an endorsement.';
comment on column public.firms.recommendation_note is
  'Public explanation of the dated editorial recommendation. Do not store private review notes, contact information or unsupported allegations here.';
comment on column public.firms.recommendation_reviewed_at is
  'Date the Nested Objects recommendation was reviewed. This does not certify complete case or contract research.';
comment on column public.firms.directory_evidence is
  'Public-only versioned sources for services, legal cases, HUD contracts and optional review platforms. Every source needs its publisher, URL and checked date; case/award status requires its own as-of date. Empty means not researched, never no cases or contracts. Private audit state belongs elsewhere.';
