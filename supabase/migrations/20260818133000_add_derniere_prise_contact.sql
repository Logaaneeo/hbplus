-- HB+ V4 · Dernière prise de contact

alter table public.contacts
add column if not exists derniere_prise_contact timestamptz;
