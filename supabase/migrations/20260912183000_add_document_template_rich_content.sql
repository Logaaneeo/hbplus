alter table public.document_templates
  add column if not exists content_rich jsonb null;

comment on column public.document_templates.content_rich is
  'Document structure TipTap. NULL pour les anciens modèles texte. content_template reste la représentation texte compatible avec le moteur historique.';
