alter table public.document_templates
  add column if not exists parent_template_id bigint null;

alter table public.document_templates
  add constraint document_templates_parent_template_id_fkey
  foreign key (parent_template_id)
  references public.document_templates(id)
  on delete set null;

alter table public.document_templates
  add constraint document_templates_no_self_parent
  check (
    parent_template_id is null
    or parent_template_id <> id
  );

create index if not exists document_templates_parent_idx
  on public.document_templates (
    utilisateur_id,
    parent_template_id
  );

comment on column public.document_templates.parent_template_id is
  'Modèle racine dont ce document est une copie. NULL pour un modèle principal.';
