BEGIN;

-- ============================================================
-- HB+ — Liaison sécurisée Projet ↔ Opportunité CRM
-- 11 septembre 2026
--
-- Objectif :
--   permettre à un projet HB+ d'être rattaché à une opportunité
--   commerciale appartenant à la même utilisatrice.
--
-- Cardinalité :
--   une opportunité peut être liée à plusieurs projets ;
--   un projet ne peut être lié qu'à une opportunité.
--
-- Sécurité :
--   l'ownership est garanti au niveau PostgreSQL par une
--   foreign key composite :
--
--   (crm_opportunite_id, utilisateur_id)
--       ->
--   (crm_opportunites.id, utilisateur_id)
--
-- crm_opportunite_id reste nullable :
-- tous les projets HB+ ne sont pas nécessairement des projets clients.
-- ============================================================


-- 1. L'opportunité doit disposer d'une clé candidate composite
-- permettant à PostgreSQL de vérifier simultanément :
--   - l'identité de l'opportunité ;
--   - son propriétaire.

ALTER TABLE public.crm_opportunites
ADD CONSTRAINT crm_opportunites_id_utilisateur_unique
UNIQUE (id, utilisateur_id);


-- 2. Ajout de la référence CRM au projet.

ALTER TABLE public.projets
ADD COLUMN crm_opportunite_id bigint NULL;


-- 3. Si un projet possède une opportunité CRM,
-- il doit également posséder un utilisateur_id.
--
-- Ceci évite qu'une FK composite soit neutralisée par un NULL
-- sur utilisateur_id.

ALTER TABLE public.projets
ADD CONSTRAINT projets_crm_requires_owner_check
CHECK (
  crm_opportunite_id IS NULL
  OR utilisateur_id IS NOT NULL
);


-- 4. Liaison sécurisée.
--
-- Politique de modification / suppression :
-- une opportunité commerciale liée ne peut ni transférer
-- automatiquement l'ownership du projet, ni être supprimée
-- tant que le lien Projet ↔ Opportunité existe.
--
-- On utilise donc NO ACTION pour UPDATE et DELETE.
--
-- UPDATE :
-- l'ownership (utilisateur_id) ne doit jamais être propagé
-- automatiquement d'une opportunité vers un projet.
--
-- DELETE :
-- une opportunité liée devra être détachée explicitement
-- avant suppression.
--
-- Cela protège le dossier projet et son propriétaire contre
-- toute mutation commerciale accidentelle.

ALTER TABLE public.projets
ADD CONSTRAINT projets_crm_opportunite_owner_fkey
FOREIGN KEY (crm_opportunite_id, utilisateur_id)
REFERENCES public.crm_opportunites (id, utilisateur_id)
ON UPDATE NO ACTION
ON DELETE NO ACTION;


-- 5. Index pour les recherches :
-- opportunité -> projet(s)

CREATE INDEX projets_crm_opportunite_id_idx
ON public.projets (crm_opportunite_id)
WHERE crm_opportunite_id IS NOT NULL;


COMMENT ON COLUMN public.projets.crm_opportunite_id IS
'Opportunité CRM à l''origine ou associée au projet. La FK composite avec utilisateur_id garantit que projet et opportunité appartiennent à la même utilisatrice.';

COMMIT;
