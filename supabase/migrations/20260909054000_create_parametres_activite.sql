-- ============================================================
-- HB+ — PARAMETRES ACTIVITE V1
--
-- Source de vérité administrative / documentaire
-- d'une activité professionnelle.
--
-- Ne remplace PAS :
-- - Mon entreprise = pilotage stratégique
-- - crm_catalogue = prestations / tarifs
-- - user_metadata = onboarding léger
-- ============================================================

create table if not exists public.parametres_activite (
  utilisateur_id uuid primary key
    references auth.users(id)
    on delete cascade,

  -- IDENTITE
  nom_commercial text,
  raison_sociale text,
  forme_juridique text,

  siren text,
  siret text,

  -- COORDONNEES
  adresse_ligne1 text,
  adresse_ligne2 text,
  code_postal text,
  ville text,
  pays text not null default 'France',

  email text,
  telephone text,

  -- TVA / FISCALITE
  regime_tva text not null default 'franchise_base'
    check (
      regime_tva in (
        'franchise_base',
        'assujetti',
        'exonere',
        'autre'
      )
    ),

  numero_tva_intracommunautaire text,

  tva_sur_debits boolean not null default false,

  -- TYPE D'ACTIVITE PAR DEFAUT
  categorie_operation_defaut text not null default 'services'
    check (
      categorie_operation_defaut in (
        'services',
        'biens',
        'mixte'
      )
    ),

  -- DOCUMENTS
  prefixe_devis text not null default 'DEV',
  prefixe_facture text not null default 'FAC',

  validite_devis_jours integer not null default 30
    check (validite_devis_jours >= 0),

  delai_paiement_jours integer not null default 30
    check (delai_paiement_jours >= 0),

  conditions_paiement text,
  mention_escompte text,

  -- PAIEMENT
  titulaire_compte text,
  iban text,
  bic text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.parametres_activite
enable row level security;
drop policy if exists
  "parametres_activite_select_own"
on public.parametres_activite;
create policy
  "parametres_activite_select_own"
on public.parametres_activite
for select
to authenticated
using (
  auth.uid() = utilisateur_id
);
drop policy if exists
  "parametres_activite_insert_own"
on public.parametres_activite;
create policy
  "parametres_activite_insert_own"
on public.parametres_activite
for insert
to authenticated
with check (
  auth.uid() = utilisateur_id
);
drop policy if exists
  "parametres_activite_update_own"
on public.parametres_activite;
create policy
  "parametres_activite_update_own"
on public.parametres_activite
for update
to authenticated
using (
  auth.uid() = utilisateur_id
)
with check (
  auth.uid() = utilisateur_id
);
drop policy if exists
  "parametres_activite_delete_own"
on public.parametres_activite;
create policy
  "parametres_activite_delete_own"
on public.parametres_activite
for delete
to authenticated
using (
  auth.uid() = utilisateur_id
);
