-- HB+ — Dossier de qualification prospect OF avant formation.
-- Données complémentaires rattachées à l'opportunité CRM existante.
-- Aucun contact ni historique commercial n'est dupliqué.

create table if not exists public.of_opportunite_details (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  utilisateur_id uuid not null references auth.users(id) on delete cascade,
  opportunite_id bigint not null unique references public.crm_opportunites(id) on delete cascade,
  contact_id bigint not null references public.contacts(id) on delete restrict,
  origine_contact text not null default 'manual'
    check (origine_contact in ('internet','email','telephone','recommandation','reseau','manual')),
  date_demande date not null default current_date,
  formation_souhaitee text,
  objectifs text,
  statut_professionnel text,
  fonction text,
  employeur text,
  niveau_initial text,
  prerequis_notes text,
  modalite_souhaitee text
    check (modalite_souhaitee is null or modalite_souhaitee in ('presentiel','distanciel','hybride','elearning','indifferent')),
  periode_souhaitee text,
  financement_type text
    check (financement_type is null or financement_type in ('personnel','employeur','opco','cpf','france_travail','autre','a_definir')),
  financeur text,
  financement_statut text
    check (financement_statut is null or financement_statut in ('a_etudier','a_demander','en_attente','accepte','refuse','sans_objet')),
  payeur_snapshot jsonb not null default '{}'::jsonb,
  session_id uuid references public.of_sessions(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists of_opportunite_details_org_idx
  on public.of_opportunite_details(organisation_id, updated_at desc);
create index if not exists of_opportunite_details_contact_idx
  on public.of_opportunite_details(organisation_id, contact_id);

comment on table public.of_opportunite_details is
'Informations de qualification et de préparation administrative d’un prospect OF, rattachées à une opportunité CRM unique.';

create or replace function public.of_validate_opportunite_details()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contact_user uuid;
  v_opportunity_user uuid;
  v_opportunity_contact bigint;
  v_session_org uuid;
begin
  if new.utilisateur_id is distinct from auth.uid() then
    raise exception 'Utilisateur OF invalide.';
  end if;

  if not public.of_is_member(new.organisation_id) then
    raise exception 'Accès à cet organisme de formation refusé.';
  end if;

  select c.utilisateur_id into v_contact_user
  from public.contacts c where c.id = new.contact_id;

  if v_contact_user is distinct from auth.uid() then
    raise exception 'Le contact prospect est introuvable ou inaccessible.';
  end if;

  select o.utilisateur_id, r.contact_id
    into v_opportunity_user, v_opportunity_contact
  from public.crm_opportunites o
  join public.crm_relations r on r.id = o.relation_id
  where o.id = new.opportunite_id;

  if v_opportunity_user is distinct from auth.uid()
     or v_opportunity_contact is distinct from new.contact_id then
    raise exception 'L’opportunité CRM ne correspond pas au contact prospect.';
  end if;

  if new.session_id is not null then
    select s.organisation_id into v_session_org
    from public.of_sessions s where s.id = new.session_id;

    if v_session_org is distinct from new.organisation_id then
      raise exception 'La session sélectionnée ne dépend pas de cet organisme.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_of_validate_opportunite_details on public.of_opportunite_details;
create trigger trg_of_validate_opportunite_details
before insert or update on public.of_opportunite_details
for each row execute function public.of_validate_opportunite_details();

alter table public.of_opportunite_details enable row level security;
revoke all on public.of_opportunite_details from anon, authenticated;
grant select, insert, update on public.of_opportunite_details to authenticated;

drop policy if exists of_opportunite_details_select on public.of_opportunite_details;
create policy of_opportunite_details_select
on public.of_opportunite_details for select to authenticated
using (public.of_is_member(organisation_id) and utilisateur_id = auth.uid());

drop policy if exists of_opportunite_details_insert on public.of_opportunite_details;
create policy of_opportunite_details_insert
on public.of_opportunite_details for insert to authenticated
with check (
  public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique'])
  and utilisateur_id = auth.uid()
);

drop policy if exists of_opportunite_details_update on public.of_opportunite_details;
create policy of_opportunite_details_update
on public.of_opportunite_details for update to authenticated
using (
  public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique'])
  and utilisateur_id = auth.uid()
)
with check (
  public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique'])
  and utilisateur_id = auth.uid()
);

drop trigger if exists trg_of_audit_opportunite_details on public.of_opportunite_details;
create trigger trg_of_audit_opportunite_details
after insert or update on public.of_opportunite_details
for each row execute function public.of_record_audit_event();
