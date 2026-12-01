create table if not exists public.anonymous_demo_usage (
  utilisateur_id uuid primary key references auth.users(id) on delete cascade,
  decharges_used integer not null default 0 check (decharges_used >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.anonymous_demo_usage enable row level security;

drop policy if exists anonymous_demo_usage_select_own on public.anonymous_demo_usage;
create policy anonymous_demo_usage_select_own
on public.anonymous_demo_usage
for select
to authenticated
using (utilisateur_id = auth.uid());

grant select on public.anonymous_demo_usage to authenticated;

drop function if exists public.consume_anonymous_demo_decharge();
create function public.consume_anonymous_demo_decharge()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_anon boolean := coalesce((auth.jwt()->>'is_anonymous')::boolean, false);
  used_count integer;
begin
  if auth.uid() is null then
    return false;
  end if;

  if not is_anon then
    return true;
  end if;

  insert into public.anonymous_demo_usage (utilisateur_id, decharges_used)
  values (auth.uid(), 0)
  on conflict (utilisateur_id) do nothing;

  select decharges_used
  into used_count
  from public.anonymous_demo_usage
  where utilisateur_id = auth.uid()
  for update;

  if coalesce(used_count, 0) >= 2 then
    return false;
  end if;

  update public.anonymous_demo_usage
  set decharges_used = decharges_used + 1,
      updated_at = now()
  where utilisateur_id = auth.uid();

  return true;
end;
$$;

grant execute on function public.consume_anonymous_demo_decharge() to authenticated;

create or replace function public.enforce_anonymous_demo_project_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_anon boolean := coalesce((auth.jwt()->>'is_anonymous')::boolean, false);
  project_count integer;
begin
  if not is_anon then
    return new;
  end if;

  if auth.uid() is null or new.utilisateur_id <> auth.uid() then
    raise exception 'HB_DEMO_PROJECT_OWNER_MISMATCH';
  end if;

  select count(*)
  into project_count
  from public.projets
  where utilisateur_id = auth.uid()
    and coalesce(archive, false) = false;

  if project_count >= 1 then
    raise exception 'HB_DEMO_PROJECT_LIMIT';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_anonymous_demo_project_limit on public.projets;
create trigger trg_enforce_anonymous_demo_project_limit
before insert on public.projets
for each row
execute function public.enforce_anonymous_demo_project_limit();

create or replace function public.handle_anonymous_user_conversion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_anonymous is true and new.is_anonymous is false then
    update public.subscriptions
    set trial_started_at = now(),
        trial_ends_at = now() + interval '7 days',
        trial_decharges_used = 0,
        updated_at = now()
    where utilisateur_id = new.id
      and stripe_subscription_id is null;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_converted_from_anonymous on auth.users;
create trigger on_auth_user_converted_from_anonymous
after update of is_anonymous on auth.users
for each row
when (old.is_anonymous is distinct from new.is_anonymous)
execute function public.handle_anonymous_user_conversion();;
