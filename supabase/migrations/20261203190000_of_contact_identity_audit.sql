-- HB+ — Identité unique CRM → OF et journal d'audit
-- Les contacts restent la source de vérité des personnes.
-- Les colonnes historiques de of_apprenants sont conservées comme instantané de compatibilité.

alter table public.of_apprenants
  add column if not exists contact_id bigint
  references public.contacts(id) on delete restrict;

create unique index if not exists of_apprenants_org_contact_uidx
  on public.of_apprenants(organisation_id, contact_id)
  where contact_id is not null;

create index if not exists of_apprenants_contact_idx
  on public.of_apprenants(contact_id);

comment on column public.of_apprenants.contact_id is
'Référence canonique vers contacts. Les champs identité historiques sont conservés pour compatibilité, mais les nouvelles fiches doivent être liées à un contact.';

-- Empêche de rattacher un contact appartenant à un autre compte.
create or replace function public.of_validate_apprenant_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contact_user uuid;
begin
  if new.contact_id is null then
    return new;
  end if;

  select c.utilisateur_id
    into v_contact_user
  from public.contacts c
  where c.id = new.contact_id;

  if not found or v_contact_user is distinct from auth.uid() then
    raise exception 'Le contact sélectionné est introuvable ou inaccessible.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_of_validate_apprenant_contact on public.of_apprenants;
create trigger trg_of_validate_apprenant_contact
before insert or update of contact_id, organisation_id
on public.of_apprenants
for each row execute function public.of_validate_apprenant_contact();

-- Journal d'audit append-only des événements administratifs et pédagogiques.
create table if not exists public.of_audit_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  entity_table text not null,
  entity_id text not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_user_id uuid references auth.users(id) on delete set null,
  occurred_at timestamptz not null default now(),
  old_values jsonb,
  new_values jsonb
);

create index if not exists of_audit_events_entity_idx
  on public.of_audit_events(organisation_id, entity_table, entity_id, occurred_at desc);
create index if not exists of_audit_events_date_idx
  on public.of_audit_events(organisation_id, occurred_at desc);

alter table public.of_audit_events enable row level security;
revoke all on public.of_audit_events from anon, authenticated;
grant select on public.of_audit_events to authenticated;

drop policy if exists of_audit_events_select_member on public.of_audit_events;
create policy of_audit_events_select_member
on public.of_audit_events for select to authenticated
using (public.of_is_member(organisation_id));

create or replace function public.of_record_audit_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb;
  v_old jsonb;
  v_new jsonb;
  v_org uuid;
  v_id text;
begin
  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
    v_old := v_row;
  else
    v_row := to_jsonb(new);
    v_new := v_row;
    if tg_op = 'UPDATE' then
      v_old := to_jsonb(old);
    end if;
  end if;

  v_org := (v_row ->> 'organisation_id')::uuid;
  v_id := v_row ->> 'id';

  if v_org is not null and v_id is not null then
    insert into public.of_audit_events (
      organisation_id, entity_table, entity_id, action,
      actor_user_id, old_values, new_values
    ) values (
      v_org, tg_table_name, v_id, tg_op,
      auth.uid(), v_old, v_new
    );
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists trg_of_audit_apprenants on public.of_apprenants;
create trigger trg_of_audit_apprenants
after insert or update or delete on public.of_apprenants
for each row execute function public.of_record_audit_event();

drop trigger if exists trg_of_audit_inscriptions on public.of_inscriptions;
create trigger trg_of_audit_inscriptions
after insert or update or delete on public.of_inscriptions
for each row execute function public.of_record_audit_event();

drop trigger if exists trg_of_audit_dossiers on public.of_dossiers;
create trigger trg_of_audit_dossiers
after insert or update or delete on public.of_dossiers
for each row execute function public.of_record_audit_event();

drop trigger if exists trg_of_audit_dossier_beneficiaires on public.of_dossier_beneficiaires;
create trigger trg_of_audit_dossier_beneficiaires
after insert or update or delete on public.of_dossier_beneficiaires
for each row execute function public.of_record_audit_event();

-- Aucun utilisateur authentifié ne peut modifier ou effacer le journal.
revoke insert, update, delete, truncate on public.of_audit_events from anon, authenticated;
