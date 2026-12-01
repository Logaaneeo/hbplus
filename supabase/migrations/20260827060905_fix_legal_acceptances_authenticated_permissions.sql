grant select, insert on table public.legal_acceptances to authenticated;
alter table public.legal_acceptances enable row level security;
drop policy if exists "Users can insert their own legal acceptances" on public.legal_acceptances;
drop policy if exists "Users can read their own legal acceptances" on public.legal_acceptances;
drop policy if exists "legal_acceptances_insert_own" on public.legal_acceptances;
drop policy if exists "legal_acceptances_select_own" on public.legal_acceptances;
create policy "legal_acceptances_insert_own" on public.legal_acceptances for insert to authenticated with check (auth.uid() = utilisateur_id);
create policy "legal_acceptances_select_own" on public.legal_acceptances for select to authenticated using (auth.uid() = utilisateur_id);;
