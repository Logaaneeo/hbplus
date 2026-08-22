-- ============================================================
-- HB+ · Droits SQL memoire_brain
-- Les RLS contrôlent ensuite l'accès ligne par ligne.
-- ============================================================

grant select, insert, update, delete
on table public.memoire_brain
to authenticated;
