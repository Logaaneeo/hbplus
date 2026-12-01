grant select, insert, update on table public.legal_acceptances to authenticated;

alter table public.legal_acceptances enable row level security;

drop policy if exists "legal_acceptances_update_own" on public.legal_acceptances;

create policy "legal_acceptances_update_own"
on public.legal_acceptances
for update
to authenticated
using (auth.uid() = utilisateur_id)
with check (auth.uid() = utilisateur_id);;
