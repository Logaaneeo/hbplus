begin;

-- ============================================================
-- HB+ — OWNERSHIP DES MODÈLES DE DOCUMENTS
--
-- commercial_documents.template_id utilise volontairement
-- une FK simple avec ON DELETE SET NULL :
--
-- supprimer un modèle ne doit jamais supprimer un document
-- déjà instancié.
--
-- Ce trigger garantit cependant qu'un document ne peut
-- jamais référencer le modèle d'une autre utilisatrice.
-- ============================================================

create or replace function
public.enforce_commercial_document_template_owner()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_template_owner uuid;
begin
  if new.template_id is null then
    return new;
  end if;

  select
    utilisateur_id
  into
    v_template_owner
  from public.document_templates
  where id = new.template_id;

  if v_template_owner is null then
    raise exception
      'Document template not found or inaccessible';
  end if;

  if v_template_owner <> new.utilisateur_id then
    raise exception
      'Document template ownership mismatch';
  end if;

  return new;
end;
$$;

drop trigger if exists
commercial_documents_template_owner_guard
on public.commercial_documents;

create trigger
commercial_documents_template_owner_guard
before insert
or update of template_id, utilisateur_id
on public.commercial_documents
for each row
execute function
public.enforce_commercial_document_template_owner();

revoke all
on function
public.enforce_commercial_document_template_owner()
from public;

comment on function
public.enforce_commercial_document_template_owner()
is
'Empêche un commercial_document de référencer un document_template appartenant à une autre utilisatrice.';

commit;
