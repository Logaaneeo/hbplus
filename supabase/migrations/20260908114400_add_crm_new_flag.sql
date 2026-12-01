-- HB+ CRM
-- Signal persistant d'entrée récente dans le tableau commercial.
--
-- est_nouveau = affiche le badge NEW
-- nouveau_at   = date du dernier signal entrant ayant marqué la relation comme nouvelle

ALTER TABLE public.crm_relations
ADD COLUMN est_nouveau boolean NOT NULL DEFAULT false;
ALTER TABLE public.crm_relations
ADD COLUMN nouveau_at timestamptz;
