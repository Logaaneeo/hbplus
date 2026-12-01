begin;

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
    qualification = any (
      array[
        'prospecter'::text,
        'devis'::text,
        'a_relancer'::text,
        'a_planifier'::text,
        'planifie'::text,
        'termine'::text,
        'archive'::text
      ]
    )
  );

commit;;
