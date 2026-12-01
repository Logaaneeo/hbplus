update public.crm_devis
set acceptance_token_hash = metadata->>'acceptance_token_hash'
where acceptance_token_hash is null
  and metadata ? 'acceptance_token_hash';;
