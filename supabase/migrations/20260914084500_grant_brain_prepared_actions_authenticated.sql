-- HB+ — Brain prepared actions
-- Le frontend authentifié peut lire et créer ses propres actions.
-- Les transitions de cycle de vie restent exclusivement pilotées par RPC.

grant select, insert
on table public.brain_prepared_actions
to authenticated;

revoke update, delete, truncate, references, trigger
on table public.brain_prepared_actions
from authenticated;
