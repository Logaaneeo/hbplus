alter table public.subscriptions
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_ends_at timestamptz;

update public.subscriptions
set trial_started_at = coalesce(trial_started_at, now()),
    trial_ends_at = coalesce(trial_ends_at, now() + interval '7 days'),
    updated_at = now()
where plan = 'free'
  and stripe_subscription_id is null
  and trial_ends_at is null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (utilisateur_id, onboarding_termine, tour_termine)
  values (new.id, false, false)
  on conflict (utilisateur_id) do nothing;

  insert into public.subscriptions (
    utilisateur_id,
    plan,
    statut,
    trial_started_at,
    trial_ends_at
  )
  values (
    new.id,
    'free',
    'active',
    now(),
    now() + interval '7 days'
  )
  on conflict (utilisateur_id) do nothing;

  insert into public.streaks (user_id, current_streak, last_active_date, updated_at)
  values (new.id, 0, current_date, now())
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;;
