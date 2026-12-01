create unique index if not exists crm_devis_acceptance_token_hash_unique_idx
  on public.crm_devis (acceptance_token_hash)
  where acceptance_token_hash is not null;;
