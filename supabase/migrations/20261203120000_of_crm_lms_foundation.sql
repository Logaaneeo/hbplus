-- ============================================================
-- HB+ — Fondations Organisme de Formation
-- Première tranche : organisations, catalogue, sessions,
-- apprenants et inscriptions.
-- Aucune table CRM historique n'est modifiée.
-- ============================================================

create table if not exists public.of_organisations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  nom text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.of_organisation_membres (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'administrateur'
    check (role in ('administrateur', 'gestionnaire_administratif', 'responsable_pedagogique', 'formateur')),
  statut text not null default 'actif'
    check (statut in ('actif', 'invite', 'suspendu')),
  created_at timestamptz not null default now(),
  unique (organisation_id, user_id)
);

create table if not exists public.of_formations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  reference text,
  intitule text not null,
  description text,
  objectifs text,
  prerequis text,
  public_vise text,
  duree_heures numeric(8,2) not null default 0 check (duree_heures >= 0),
  modalite text not null default 'presentiel'
    check (modalite in ('presentiel', 'distanciel', 'hybride', 'elearning')),
  prix_ht numeric(12,2) not null default 0 check (prix_ht >= 0),
  taux_tva numeric(5,2) not null default 0 check (taux_tva >= 0),
  actif boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);

create table if not exists public.of_sessions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  formation_id uuid not null references public.of_formations(id) on delete restrict,
  reference text,
  date_debut date,
  date_fin date,
  modalite text not null default 'presentiel'
    check (modalite in ('presentiel', 'distanciel', 'hybride', 'elearning')),
  lieu text,
  capacite integer check (capacite is null or capacite > 0),
  formateur_nom text,
  statut text not null default 'planifiee'
    check (statut in ('brouillon', 'planifiee', 'ouverte', 'en_cours', 'terminee', 'annulee')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (date_fin is null or date_debut is null or date_fin >= date_debut),
  unique (id, organisation_id),
  foreign key (formation_id, organisation_id)
    references public.of_formations(id, organisation_id) on delete restrict
);

create table if not exists public.of_apprenants (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  prenom text not null,
  nom text not null,
  email text,
  telephone text,
  entreprise text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);

create table if not exists public.of_inscriptions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  session_id uuid not null references public.of_sessions(id) on delete cascade,
  apprenant_id uuid not null references public.of_apprenants(id) on delete restrict,
  statut text not null default 'preinscrit'
    check (statut in ('preinscrit', 'confirmee', 'en_cours', 'terminee', 'annulee', 'absent')),
  prix_ht numeric(12,2) check (prix_ht is null or prix_ht >= 0),
  financeur text,
  date_inscription timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (session_id, apprenant_id),
  foreign key (session_id, organisation_id)
    references public.of_sessions(id, organisation_id) on delete cascade,
  foreign key (apprenant_id, organisation_id)
    references public.of_apprenants(id, organisation_id) on delete restrict
);

create index if not exists of_membres_user_idx on public.of_organisation_membres(user_id, statut);
create index if not exists of_formations_org_idx on public.of_formations(organisation_id, actif);
create index if not exists of_sessions_org_dates_idx on public.of_sessions(organisation_id, date_debut);
create index if not exists of_sessions_formation_idx on public.of_sessions(formation_id);
create index if not exists of_apprenants_org_idx on public.of_apprenants(organisation_id, nom, prenom);
create index if not exists of_inscriptions_session_idx on public.of_inscriptions(session_id);
create index if not exists of_inscriptions_apprenant_idx on public.of_inscriptions(apprenant_id);

create or replace function public.of_is_member(p_organisation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.of_organisation_membres m
    where m.organisation_id = p_organisation_id
      and m.user_id = auth.uid()
      and m.statut = 'actif'
  );
$$;

create or replace function public.of_has_role(
  p_organisation_id uuid,
  p_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.of_organisation_membres m
    where m.organisation_id = p_organisation_id
      and m.user_id = auth.uid()
      and m.statut = 'actif'
      and m.role = any(p_roles)
  );
$$;

create or replace function public.of_add_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.of_organisation_membres (
    organisation_id, user_id, role, statut
  )
  values (new.id, new.owner_id, 'administrateur', 'actif')
  on conflict (organisation_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_of_add_owner_membership on public.of_organisations;
create trigger trg_of_add_owner_membership
after insert on public.of_organisations
for each row execute function public.of_add_owner_membership();

create or replace function public.of_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_of_organisations_updated_at on public.of_organisations;
create trigger trg_of_organisations_updated_at before update on public.of_organisations
for each row execute function public.of_touch_updated_at();
drop trigger if exists trg_of_formations_updated_at on public.of_formations;
create trigger trg_of_formations_updated_at before update on public.of_formations
for each row execute function public.of_touch_updated_at();
drop trigger if exists trg_of_sessions_updated_at on public.of_sessions;
create trigger trg_of_sessions_updated_at before update on public.of_sessions
for each row execute function public.of_touch_updated_at();
drop trigger if exists trg_of_apprenants_updated_at on public.of_apprenants;
create trigger trg_of_apprenants_updated_at before update on public.of_apprenants
for each row execute function public.of_touch_updated_at();

alter table public.of_organisations enable row level security;
alter table public.of_organisation_membres enable row level security;
alter table public.of_formations enable row level security;
alter table public.of_sessions enable row level security;
alter table public.of_apprenants enable row level security;
alter table public.of_inscriptions enable row level security;

drop policy if exists of_organisations_select on public.of_organisations;
create policy of_organisations_select on public.of_organisations
for select to authenticated using (public.of_is_member(id));
drop policy if exists of_organisations_insert on public.of_organisations;
create policy of_organisations_insert on public.of_organisations
for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists of_organisations_update on public.of_organisations;
create policy of_organisations_update on public.of_organisations
for update to authenticated
using (public.of_has_role(id, array['administrateur']))
with check (public.of_has_role(id, array['administrateur']));

drop policy if exists of_membres_select on public.of_organisation_membres;
create policy of_membres_select on public.of_organisation_membres
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_membres_insert on public.of_organisation_membres;
create policy of_membres_insert on public.of_organisation_membres
for insert to authenticated
with check (
  user_id = auth.uid()
  and role = 'administrateur'
  and exists (
    select 1 from public.of_organisations o
    where o.id = organisation_id and o.owner_id = auth.uid()
  )
);
drop policy if exists of_membres_update on public.of_organisation_membres;
create policy of_membres_update on public.of_organisation_membres
for update to authenticated
using (public.of_has_role(organisation_id, array['administrateur']))
with check (public.of_has_role(organisation_id, array['administrateur']));
drop policy if exists of_membres_delete on public.of_organisation_membres;
create policy of_membres_delete on public.of_organisation_membres
for delete to authenticated
using (public.of_has_role(organisation_id, array['administrateur']) and user_id <> auth.uid());

drop policy if exists of_formations_select on public.of_formations;
create policy of_formations_select on public.of_formations
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_formations_insert on public.of_formations;
create policy of_formations_insert on public.of_formations
for insert to authenticated
with check (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']));
drop policy if exists of_formations_update on public.of_formations;
create policy of_formations_update on public.of_formations
for update to authenticated
using (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']))
with check (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']));
drop policy if exists of_formations_delete on public.of_formations;
create policy of_formations_delete on public.of_formations
for delete to authenticated
using (public.of_has_role(organisation_id, array['administrateur','responsable_pedagogique']));

drop policy if exists of_sessions_select on public.of_sessions;
create policy of_sessions_select on public.of_sessions
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_sessions_insert on public.of_sessions;
create policy of_sessions_insert on public.of_sessions
for insert to authenticated
with check (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']));
drop policy if exists of_sessions_update on public.of_sessions;
create policy of_sessions_update on public.of_sessions
for update to authenticated
using (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']))
with check (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']));
drop policy if exists of_sessions_delete on public.of_sessions;
create policy of_sessions_delete on public.of_sessions
for delete to authenticated
using (public.of_has_role(organisation_id, array['administrateur','responsable_pedagogique']));

drop policy if exists of_apprenants_select on public.of_apprenants;
create policy of_apprenants_select on public.of_apprenants
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_apprenants_insert on public.of_apprenants;
create policy of_apprenants_insert on public.of_apprenants
for insert to authenticated
with check (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']));
drop policy if exists of_apprenants_update on public.of_apprenants;
create policy of_apprenants_update on public.of_apprenants
for update to authenticated
using (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']))
with check (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']));
drop policy if exists of_apprenants_delete on public.of_apprenants;
create policy of_apprenants_delete on public.of_apprenants
for delete to authenticated
using (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif']));

drop policy if exists of_inscriptions_select on public.of_inscriptions;
create policy of_inscriptions_select on public.of_inscriptions
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_inscriptions_insert on public.of_inscriptions;
create policy of_inscriptions_insert on public.of_inscriptions
for insert to authenticated
with check (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']));
drop policy if exists of_inscriptions_update on public.of_inscriptions;
create policy of_inscriptions_update on public.of_inscriptions
for update to authenticated
using (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']))
with check (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique']));
drop policy if exists of_inscriptions_delete on public.of_inscriptions;
create policy of_inscriptions_delete on public.of_inscriptions
for delete to authenticated
using (public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif']));

grant select, insert, update on public.of_organisations to authenticated;
grant select, insert, update, delete on public.of_organisation_membres to authenticated;
grant select, insert, update, delete on public.of_formations to authenticated;
grant select, insert, update, delete on public.of_sessions to authenticated;
grant select, insert, update, delete on public.of_apprenants to authenticated;
grant select, insert, update, delete on public.of_inscriptions to authenticated;
revoke all on function public.of_is_member(uuid) from public, anon;
revoke all on function public.of_has_role(uuid, text[]) from public, anon;
grant execute on function public.of_is_member(uuid) to authenticated;
grant execute on function public.of_has_role(uuid, text[]) to authenticated;
