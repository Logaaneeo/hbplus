-- Vérifier si une table profiles existe, sinon utiliser les metadata Supabase Auth
-- On ajoute onboarding_termine dans une table user_settings simple
create table if not exists public.user_settings (
  utilisateur_id uuid primary key references auth.users(id) on delete cascade,
  onboarding_termine boolean default false,
  heure_debut varchar(10) default null,
  created_at timestamptz default now()
);

alter table public.user_settings enable row level security;

create policy "Users can manage their own settings" on public.user_settings
  for all to authenticated
  using (auth.uid() = utilisateur_id)
  with check (auth.uid() = utilisateur_id);

grant select, insert, update on public.user_settings to authenticated;;
