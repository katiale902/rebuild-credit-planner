-- Preview only. Apply in a dedicated Supabase test project.
create table if not exists public.onboarding_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  draft_disclosure_version text not null check (draft_disclosure_version = 'preview-1'),
  draft_acknowledged_at timestamptz not null default now(),
  data_source text not null check (data_source in ('manual', 'sandbox')),
  goal text not null check (goal in ('utilization', 'payment-history', 'report-accuracy', 'general')),
  monthly_budget numeric(12,2) not null check (monthly_budget >= 0 and monthly_budget <= 1000000000),
  priority text not null check (priority in ('minimums', 'balances', 'reports')),
  roadmap_completed text[] not null default '{}'::text[],
  updated_at timestamptz not null default now()
);

alter table public.onboarding_profiles enable row level security;
revoke all on public.onboarding_profiles from anon;
grant select, insert, update, delete on public.onboarding_profiles to authenticated;

drop policy if exists "Verified users manage their onboarding profile" on public.onboarding_profiles;
create policy "Verified users manage their onboarding profile"
on public.onboarding_profiles
for all
to authenticated
using ((select auth.uid()) = user_id and (select auth.jwt()->>'aal') = 'aal2')
with check ((select auth.uid()) = user_id and (select auth.jwt()->>'aal') = 'aal2');
