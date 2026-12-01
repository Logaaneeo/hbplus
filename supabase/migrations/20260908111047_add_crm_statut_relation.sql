-- HB+ CRM
-- Statut durable de la relation commerciale.
--
-- prospect = aucun devis signé à ce jour
-- client   = au moins un devis signé
--
-- La qualification CRM reste indépendante :
-- un prospect ou un client peut notamment être "a_relancer".

ALTER TABLE public.crm_relations
ADD COLUMN statut_relation text NOT NULL DEFAULT 'prospect';
ALTER TABLE public.crm_relations
ADD CONSTRAINT crm_relations_statut_relation_check
CHECK (statut_relation IN ('prospect', 'client'));
