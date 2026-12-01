alter table public.subscriptions
  add column if not exists trial_decharges_used integer not null default 0;

create or replace function public.consume_trial_decharge()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  sub public.subscriptions%rowtype;
begin
  select * into sub
  from public.subscriptions
  where utilisateur_id = auth.uid()
  for update;

  if not found then
    return false;
  end if;

  if sub.plan = 'pro'
     and sub.statut in ('active','trialing')
     and sub.stripe_subscription_id is not null then
    return true;
  end if;

  if sub.trial_ends_at is null or sub.trial_ends_at <= now() then
    return false;
  end if;

  if sub.trial_decharges_used >= 2 then
    return false;
  end if;

  update public.subscriptions
  set trial_decharges_used = trial_decharges_used + 1,
      updated_at = now()
  where utilisateur_id = auth.uid();

  return true;
end;
$$;

revoke all on function public.consume_trial_decharge() from public;
revoke all on function public.consume_trial_decharge() from anon;
grant execute on function public.consume_trial_decharge() to authenticated;

create or replace function public.enforce_trial_project_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  sub public.subscriptions%rowtype;
  nb integer;
begin
  select * into sub
  from public.subscriptions
  where utilisateur_id = new.utilisateur_id;

  if not found then
    raise exception 'HB_SUBSCRIPTION_REQUIRED';
  end if;

  if sub.plan = 'pro'
     and sub.statut in ('active','trialing')
     and sub.stripe_subscription_id is not null then
    return new;
  end if;

  if sub.trial_ends_at is null or sub.trial_ends_at <= now() then
    raise exception 'HB_TRIAL_EXPIRED';
  end if;

  select count(*) into nb
  from public.projets
  where utilisateur_id = new.utilisateur_id
    and coalesce(archive, false) = false;

  if nb >= 1 then
    raise exception 'HB_TRIAL_PROJECT_LIMIT';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_trial_project_limit on public.projets;
create trigger trg_enforce_trial_project_limit
before insert on public.projets
for each row
execute function public.enforce_trial_project_limit();;
