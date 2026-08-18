create table if not exists public.streaks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_streak integer not null default 1,
  last_active_date date not null default current_date,
  updated_at timestamptz not null default now()
);

alter table public.streaks enable row level security;

create policy "streaks_select_own" on public.streaks
  for select using (auth.uid() = user_id);

create policy "streaks_insert_own" on public.streaks
  for insert with check (auth.uid() = user_id);

create policy "streaks_update_own" on public.streaks
  for update using (auth.uid() = user_id);
;
