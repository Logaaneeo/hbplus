
-- Ajouter projet_lie dans contacts (text, nullable)
ALTER TABLE public.contacts
ADD COLUMN IF NOT EXISTS projet_lie text;

-- Renommer contact_lies en contacts_lies dans projets pour aligner avec le code
ALTER TABLE public.projets
RENAME COLUMN contact_lies TO contacts_lies;
;
