-- Une décision est un CHOIX à effectuer, jamais une tâche. Table dédiée.
create table if not exists public.decisions (
  id            bigint generated always as identity primary key,
  utilisateur_id uuid not null references auth.users(id) on delete cascade,
  question      text not null,
  sphere        text not null default 'pro' check (sphere in ('pro','perso')),
  statut        text not null default 'ouverte' check (statut in ('ouverte','reportee','decidee')),
  importance    smallint not null default 2,          -- 1 basse · 2 moyenne · 3 haute
  projet_id     bigint references public.projets(id) on delete set null,
  idee_source_id bigint references public.idees(id) on delete set null,
  commentaire   text,
  date_creation timestamptz not null default now(),
  date_decision timestamptz,
  archive       boolean not null default false
);

create table if not exists public.decision_suggestions (
  id          bigint generated always as identity primary key,
  decision_id bigint not null references public.decisions(id) on delete cascade,
  texte       text not null,
  valide      boolean not null default true,
  projet_id   bigint references public.projets(id) on delete set null,
  ordre       smallint not null default 0
);

create index if not exists decisions_user_statut_idx on public.decisions (utilisateur_id, statut) where archive = false;
create index if not exists decision_suggestions_decision_idx on public.decision_suggestions (decision_id);

-- Sécurité : chaque utilisatrice ne voit et ne touche que SES décisions.
alter table public.decisions enable row level security;
alter table public.decision_suggestions enable row level security;

create policy "decisions_par_proprietaire" on public.decisions
  for all using (auth.uid() = utilisateur_id) with check (auth.uid() = utilisateur_id);

-- Les suggestions héritent de la propriété de leur décision parente.
create policy "suggestions_par_decision" on public.decision_suggestions
  for all using (exists (
    select 1 from public.decisions d
    where d.id = decision_suggestions.decision_id and d.utilisateur_id = auth.uid()
  )) with check (exists (
    select 1 from public.decisions d
    where d.id = decision_suggestions.decision_id and d.utilisateur_id = auth.uid()
  ));

grant all on public.decisions to authenticated;
grant all on public.decision_suggestions to authenticated;;
