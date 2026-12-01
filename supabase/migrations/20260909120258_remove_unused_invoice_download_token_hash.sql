drop index if exists public.crm_factures_download_token_hash_unique;
alter table public.crm_factures drop column if exists download_token_hash;;
