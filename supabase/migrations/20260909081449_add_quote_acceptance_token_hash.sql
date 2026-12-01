alter table public.crm_devis
  add column if not exists acceptance_token_hash text;

update public.crm_devis
set acceptance_token_hash = metadata->>'acceptance_token_hash'
where acceptance_token_hash is null
  and metadata ? 'acceptance_token_hash';

create index if not exists crm_devis_acceptance_token_hash_idx
  on public.crm_devis (acceptance_token_hash)
  where acceptance_token_hash is not null;;
