create table if not exists public.idees_historique (
  id bigint generated always as identity primary key,
  idee_id bigint not null references public.idees(id) on delete cascade,
  utilisateur_id uuid not null references auth.users(id) on delete cascade,
  section text not null,
  texte text not null,
  created_at timestamptz not null default now()
);

create index if not exists idees_historique_idee_id_idx
  on public.idees_historique (idee_id);

alter table public.idees_historique enable row level security;

create policy idees_historique_select_own on public.idees_historique
  for select using (auth.uid() = utilisateur_id);

create policy idees_historique_insert_own on public.idees_historique
  for insert with check (auth.uid() = utilisateur_id);

create policy idees_historique_delete_own on public.idees_historique
  for delete using (auth.uid() = utilisateur_id);

grant select, insert, delete on public.idees_historique to authenticated;;
