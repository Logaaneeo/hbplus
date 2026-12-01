-- HB+ CRM
-- Fusion définitive de l'ancien état `a_contacter` dans `prospecter`.
-- La migration est idempotente sur les données existantes.

update public.crm_opportunites
set qualification = 'prospecter'
where qualification = 'a_contacter';

alter table public.crm_opportunites
  alter column qualification set default 'prospecter';

alter table public.crm_opportunites
  drop constraint if exists crm_opportunites_qualification_check;

alter table public.crm_opportunites
  add constraint crm_opportunites_qualification_check
  check (
    qualification in (
      'prospecter',
      'devis',
      'a_relancer',
      'a_planifier',
      'planifie',
      'termine',
      'archive'
    )
  );
