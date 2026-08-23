-- ============================================================
-- HB+ · Sécurisation fiche idée
-- Tables :
--   - idee_notes
--   - idee_historique
--
-- Chaque utilisatrice ne peut lire / écrire que ses propres lignes.
-- ============================================================


-- ------------------------------------------------------------
-- IDEE_NOTES
-- ------------------------------------------------------------

alter table public.idee_notes
enable row level security;


drop policy if exists
"idee_notes_select_own"
on public.idee_notes;

create policy
"idee_notes_select_own"
on public.idee_notes
for select
to authenticated
using (
  utilisateur_id = auth.uid()
);


drop policy if exists
"idee_notes_insert_own"
on public.idee_notes;

create policy
"idee_notes_insert_own"
on public.idee_notes
for insert
to authenticated
with check (
  utilisateur_id = auth.uid()
);


drop policy if exists
"idee_notes_update_own"
on public.idee_notes;

create policy
"idee_notes_update_own"
on public.idee_notes
for update
to authenticated
using (
  utilisateur_id = auth.uid()
)
with check (
  utilisateur_id = auth.uid()
);


drop policy if exists
"idee_notes_delete_own"
on public.idee_notes;

create policy
"idee_notes_delete_own"
on public.idee_notes
for delete
to authenticated
using (
  utilisateur_id = auth.uid()
);


grant select, insert, update, delete
on table public.idee_notes
to authenticated;


-- ------------------------------------------------------------
-- IDEE_HISTORIQUE
-- ------------------------------------------------------------

alter table public.idee_historique
enable row level security;


drop policy if exists
"idee_historique_select_own"
on public.idee_historique;

create policy
"idee_historique_select_own"
on public.idee_historique
for select
to authenticated
using (
  utilisateur_id = auth.uid()
);


drop policy if exists
"idee_historique_insert_own"
on public.idee_historique;

create policy
"idee_historique_insert_own"
on public.idee_historique
for insert
to authenticated
with check (
  utilisateur_id = auth.uid()
);


drop policy if exists
"idee_historique_update_own"
on public.idee_historique;

create policy
"idee_historique_update_own"
on public.idee_historique
for update
to authenticated
using (
  utilisateur_id = auth.uid()
)
with check (
  utilisateur_id = auth.uid()
);


drop policy if exists
"idee_historique_delete_own"
on public.idee_historique;

create policy
"idee_historique_delete_own"
on public.idee_historique
for delete
to authenticated
using (
  utilisateur_id = auth.uid()
);


grant select, insert, update, delete
on table public.idee_historique
to authenticated;
