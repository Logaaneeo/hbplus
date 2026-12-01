alter table public.crm_factures add column if not exists download_token_hash text;
create unique index if not exists crm_factures_download_token_hash_unique on public.crm_factures(download_token_hash) where download_token_hash is not null;;
