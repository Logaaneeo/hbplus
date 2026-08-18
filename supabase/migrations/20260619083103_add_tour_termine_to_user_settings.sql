alter table public.user_settings
  add column if not exists tour_termine boolean default false;;
