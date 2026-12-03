-- ============================================================
-- HB+ — DOSSIERS OF déclenchés par l'acceptation d'un devis CRM
-- Cette migration est additive : aucune table CRM existante
-- n'est supprimée ou renommée.
-- ============================================================

create table if not exists public.of_dossiers (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  utilisateur_id uuid not null references auth.users(id) on delete restrict,
  relation_id bigint not null references public.crm_relations(id) on delete restrict,
  opportunite_id bigint references public.crm_opportunites(id) on delete restrict,
  devis_id bigint not null references public.crm_devis(id) on delete restrict,
  numero_devis text,
  accepte_at timestamptz not null,
  statut text not null default 'beneficiaires_a_completer'
    check (statut in ('beneficiaires_a_completer', 'a_completer', 'en_cours', 'complet', 'annule')),
  payeur_snapshot jsonb not null default '{}'::jsonb,
  devis_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (devis_id),
  unique (id, organisation_id)
);

create table if not exists public.of_dossier_lignes (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  dossier_id uuid not null,
  source_devis_ligne_id bigint,
  position integer not null default 1,
  description text not null,
  quantite numeric(12,3) not null default 1,
  unite text,
  prix_unitaire_ht numeric(12,2) not null default 0,
  taux_tva numeric(7,3) not null default 0,
  montant_ht numeric(12,2) not null default 0,
  montant_tva numeric(12,2) not null default 0,
  montant_ttc numeric(12,2) not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (dossier_id, organisation_id)
    references public.of_dossiers(id, organisation_id) on delete cascade,
  unique (id, organisation_id)
);

create table if not exists public.of_dossier_beneficiaires (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  dossier_id uuid not null,
  dossier_ligne_id uuid,
  apprenant_id uuid,
  statut text not null default 'a_identifier'
    check (statut in ('a_identifier', 'a_completer', 'a_valider', 'valide')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (dossier_id, organisation_id)
    references public.of_dossiers(id, organisation_id) on delete cascade,
  foreign key (dossier_ligne_id, organisation_id)
    references public.of_dossier_lignes(id, organisation_id) on delete restrict,
  foreign key (apprenant_id, organisation_id)
    references public.of_apprenants(id, organisation_id) on delete restrict,
  unique (dossier_id, dossier_ligne_id, apprenant_id)
);

create index if not exists of_dossiers_org_status_idx
  on public.of_dossiers(organisation_id, statut, created_at desc);
create index if not exists of_dossier_lignes_dossier_idx
  on public.of_dossier_lignes(dossier_id, position);
create index if not exists of_dossier_beneficiaires_dossier_idx
  on public.of_dossier_beneficiaires(dossier_id, statut);

alter table public.of_dossiers enable row level security;
alter table public.of_dossier_lignes enable row level security;
alter table public.of_dossier_beneficiaires enable row level security;

drop policy if exists of_dossiers_select on public.of_dossiers;
create policy of_dossiers_select on public.of_dossiers
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_dossiers_update on public.of_dossiers;
create policy of_dossiers_update on public.of_dossiers
for update to authenticated
using (public.of_has_role(organisation_id, array['administrateur', 'gestionnaire_administratif']))
with check (public.of_has_role(organisation_id, array['administrateur', 'gestionnaire_administratif']));

drop policy if exists of_dossier_lignes_select on public.of_dossier_lignes;
create policy of_dossier_lignes_select on public.of_dossier_lignes
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_dossier_beneficiaires_select on public.of_dossier_beneficiaires;
create policy of_dossier_beneficiaires_select on public.of_dossier_beneficiaires
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_dossier_beneficiaires_insert on public.of_dossier_beneficiaires;
create policy of_dossier_beneficiaires_insert on public.of_dossier_beneficiaires
for insert to authenticated
with check (
  public.of_has_role(organisation_id, array['administrateur', 'gestionnaire_administratif', 'responsable_pedagogique'])
  and exists (
    select 1 from public.of_dossiers d
    where d.id = dossier_id and d.organisation_id = organisation_id
  )
  and (
    dossier_ligne_id is null or exists (
      select 1 from public.of_dossier_lignes l
      where l.id = dossier_ligne_id and l.dossier_id = dossier_id
        and l.organisation_id = organisation_id
    )
  )
  and (
    apprenant_id is null or exists (
      select 1 from public.of_apprenants a
      where a.id = apprenant_id and a.organisation_id = organisation_id
    )
  )
);
drop policy if exists of_dossier_beneficiaires_update on public.of_dossier_beneficiaires;
create policy of_dossier_beneficiaires_update on public.of_dossier_beneficiaires
for update to authenticated
using (public.of_has_role(organisation_id, array['administrateur', 'gestionnaire_administratif', 'responsable_pedagogique']))
with check (public.of_has_role(organisation_id, array['administrateur', 'gestionnaire_administratif', 'responsable_pedagogique']));

grant select, update on public.of_dossiers to authenticated;
grant select on public.of_dossier_lignes to authenticated;
grant select, insert, update on public.of_dossier_beneficiaires to authenticated;

create or replace function public.of_create_dossier_from_accepted_quote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_organisation_id uuid;
  v_dossier_id uuid;
  v_dossier_created boolean := false;
  v_relation public.crm_relations%rowtype;
  v_line record;
begin
  if new.statut <> 'accepted' or new.accepted_at is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.statut = 'accepted' then
    return new;
  end if;

  select * into v_relation
  from public.crm_relations r
  where r.id = new.relation_id
    and r.utilisateur_id = new.utilisateur_id;

  if not found then
    raise exception 'Relation CRM du devis accepté introuvable.';
  end if;

  -- Reprend l'organisation active la plus ancienne, comme le workspace OF.
  select m.organisation_id into v_organisation_id
  from public.of_organisation_membres m
  where m.user_id = new.utilisateur_id and m.statut = 'actif'
  order by m.created_at asc
  limit 1;

  if v_organisation_id is null then
    insert into public.of_organisations(owner_id, nom)
    values (new.utilisateur_id, 'Mon organisme de formation')
    returning id into v_organisation_id;
    -- Le trigger of_add_owner_membership crée l'adhésion administrateur.
  end if;

  insert into public.of_dossiers (
    organisation_id, utilisateur_id, relation_id, opportunite_id,
    devis_id, numero_devis, accepte_at, statut,
    payeur_snapshot, devis_snapshot
  )
  values (
    v_organisation_id,
    new.utilisateur_id,
    new.relation_id,
    new.opportunite_id,
    new.id,
    new.numero,
    new.accepted_at,
    'beneficiaires_a_completer',
    jsonb_build_object(
      'relation_id', v_relation.id,
      'entreprise', v_relation.entreprise,
      'contact_id', v_relation.contact_id
    ),
    jsonb_build_object(
      'numero', new.numero,
      'libelle', new.libelle,
      'montant_ht', new.montant_ht,
      'total_tva', new.total_tva,
      'montant_ttc', new.montant_ttc,
      'client_snapshot', new.client_snapshot,
      'conditions_snapshot', new.conditions_snapshot
    )
  )
  on conflict (devis_id) do nothing
  returning id into v_dossier_id;

  v_dossier_created := v_dossier_id is not null;

  if not v_dossier_created then
    -- Une conversion déjà réalisée ne doit jamais recopier les lignes.
    return new;
  end if;

  -- Instantané des lignes exactes du devis accepté.
  for v_line in
    select l.*
    from public.crm_devis_lignes l
    where l.devis_id = new.id
      and l.utilisateur_id = new.utilisateur_id
    order by l.position, l.id
  loop
    insert into public.of_dossier_lignes (
      organisation_id, dossier_id, source_devis_ligne_id,
      position, description, quantite, unite,
      prix_unitaire_ht, taux_tva, montant_ht, montant_tva, montant_ttc,
      metadata
    )
    values (
      v_organisation_id, v_dossier_id, v_line.id,
      v_line.position, v_line.description, v_line.quantite, v_line.unite,
      v_line.prix_unitaire_ht, v_line.taux_tva,
      v_line.montant_ht, v_line.montant_tva, v_line.montant_ttc,
      coalesce(v_line.metadata, '{}'::jsonb)
    )
    on conflict do nothing;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_of_create_dossier_from_accepted_quote on public.crm_devis;
create trigger trg_of_create_dossier_from_accepted_quote
after insert or update of statut, accepted_at on public.crm_devis
for each row
when (new.statut = 'accepted' and new.accepted_at is not null)
execute function public.of_create_dossier_from_accepted_quote();

comment on table public.of_dossiers is
'Dossier administratif OF créé automatiquement à la première acceptation du devis CRM source.';
comment on table public.of_dossier_lignes is
'Instantané immuable des lignes commerciales du devis accepté, indépendant des évolutions ultérieures du catalogue.';
comment on table public.of_dossier_beneficiaires is
'Bénéficiaires à identifier ou rattacher au dossier administratif ; distincts du payeur et de l’inscription à une session.';
