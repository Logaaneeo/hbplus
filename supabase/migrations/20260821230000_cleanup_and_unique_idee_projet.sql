-- ============================================================
-- HB+ · Une idée/tâche centrale = maximum un projet
--
-- 1. Nettoyer les anciennes liaisons multiples
-- 2. Conserver la liaison la plus récente
-- 3. Empêcher définitivement les doublons
-- ============================================================

-- Nettoyage des doublons historiques.
delete from public.idees_projets ancien
using public.idees_projets recent
where ancien.idee_id = recent.idee_id
  and (
    ancien.created_at < recent.created_at
    or (
      ancien.created_at = recent.created_at
      and ancien.id < recent.id
    )
  );

-- Verrouillage métier.
create unique index if not exists idx_idees_projets_unique_idee
  on public.idees_projets(idee_id);
