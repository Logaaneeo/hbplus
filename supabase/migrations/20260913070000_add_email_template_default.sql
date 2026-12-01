begin;

alter table public.email_templates
  add column if not exists is_default boolean
  not null default false;

alter table public.email_templates
  drop constraint if exists email_templates_default_requires_active;

alter table public.email_templates
  add constraint email_templates_default_requires_active
  check (
    is_default = false
    or actif = true
  );

create unique index if not exists
  email_templates_one_default_per_usage_idx
on public.email_templates (
  utilisateur_id,
  usage
)
where is_default = true;

/*
 * Migration douce :
 * lorsqu'une utilisatrice possède exactement un modèle actif
 * pour un usage, ce modèle devient son modèle par défaut.
 *
 * Cela permet notamment de conserver le comportement attendu
 * pour le modèle "Relance devis" déjà existant sans dépendre
 * de son nom.
 */
with unique_active_usage as (
  select
    utilisateur_id,
    usage,
    min(id) as template_id
  from public.email_templates
  where actif = true
  group by
    utilisateur_id,
    usage
  having count(*) = 1
)
update public.email_templates as template
set
  is_default = true,
  updated_at = now()
from unique_active_usage
where template.id = unique_active_usage.template_id
  and template.is_default = false;

comment on column public.email_templates.is_default is
'Indique le modèle automatiquement proposé par HB+ pour cet usage. Un seul modèle par défaut maximum par utilisatrice et par usage.';

commit;
