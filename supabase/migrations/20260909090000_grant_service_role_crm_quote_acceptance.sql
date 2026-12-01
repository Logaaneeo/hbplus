-- HB+ — réponse publique aux devis
-- L'Edge Function quote-acceptance utilise service_role.
-- Les privilèges SQL explicites sont nécessaires en plus du bypass RLS.

grant usage on schema public
to service_role;
grant select, update
on table public.crm_devis
to service_role;
grant select, update
on table public.crm_opportunites
to service_role;
grant select, update
on table public.crm_relations
to service_role;
grant select, insert
on table public.crm_interactions
to service_role;
notify pgrst, 'reload schema';
