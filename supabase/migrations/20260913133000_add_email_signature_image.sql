alter table public.parametres_activite
  add column if not exists email_signature_image_path text null,
  add column if not exists email_signature_image_width integer not null default 320;

alter table public.parametres_activite
  drop constraint if exists parametres_activite_email_signature_image_width_check;

alter table public.parametres_activite
  add constraint parametres_activite_email_signature_image_width_check
  check (
    email_signature_image_width between 80 and 700
  );

comment on column public.parametres_activite.email_signature_image_path
  is 'Chemin privé Storage de l image utilisée comme signature email.';

comment on column public.parametres_activite.email_signature_image_width
  is 'Largeur d affichage de la signature email image en pixels.';
