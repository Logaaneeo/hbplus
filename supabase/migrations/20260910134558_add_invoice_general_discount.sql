alter table public.crm_factures
  add column if not exists remise_generale_type text null,
  add column if not exists remise_generale_valeur numeric(12,2) not null default 0,
  add column if not exists remise_generale_ht numeric(12,2) not null default 0;

alter table public.crm_factures
  drop constraint if exists crm_factures_remise_generale_type_check,
  add constraint crm_factures_remise_generale_type_check
    check (
      remise_generale_type is null
      or remise_generale_type in ('percent', 'amount')
    ),
  drop constraint if exists crm_factures_remise_generale_valeur_check,
  add constraint crm_factures_remise_generale_valeur_check
    check (remise_generale_valeur >= 0),
  drop constraint if exists crm_factures_remise_generale_ht_check,
  add constraint crm_factures_remise_generale_ht_check
    check (remise_generale_ht >= 0);;
