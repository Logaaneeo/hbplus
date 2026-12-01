begin;

create or replace function public.set_email_template_default(
  p_template_id bigint
)
returns public.email_templates
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_usage text;
  v_template public.email_templates;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Utilisateur non authentifié.';
  end if;

  /*
   * Verrouille le modèle demandé afin que deux mutations
   * concurrentes sur le même modèle ne puissent pas se croiser.
   */
  select *
  into v_template
  from public.email_templates
  where id = p_template_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Modèle email introuvable ou inaccessible.';
  end if;

  if v_template.actif is not true then
    raise exception 'Un modèle désactivé ne peut pas devenir le modèle par défaut.';
  end if;

  v_usage := v_template.usage;

  /*
   * Retire d'abord l'ancien défaut du même usage.
   * L'index unique partiel reste donc respecté pendant toute
   * l'opération.
   */
  update public.email_templates
  set
    is_default = false,
    updated_at = now()
  where utilisateur_id = v_user_id
    and usage = v_usage
    and is_default = true
    and id <> p_template_id;

  /*
   * Définit le modèle demandé comme nouveau défaut.
   */
  update public.email_templates
  set
    is_default = true,
    updated_at = now()
  where id = p_template_id
    and utilisateur_id = v_user_id
  returning *
  into v_template;

  return v_template;
end;
$$;

revoke all
on function public.set_email_template_default(bigint)
from public;

grant execute
on function public.set_email_template_default(bigint)
to authenticated;

comment on function public.set_email_template_default(bigint) is
'Définit atomiquement le modèle email par défaut pour son usage, pour l’utilisatrice authentifiée uniquement.';

commit;
