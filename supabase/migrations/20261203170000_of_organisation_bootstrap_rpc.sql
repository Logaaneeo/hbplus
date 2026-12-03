-- Create or retrieve the current user's OF organisation atomically.
-- SECURITY DEFINER is restricted to authenticated users and always derives
-- the owner from auth.uid(); callers cannot choose another owner.
create or replace function public.of_get_or_create_organisation()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_organisation public.of_organisations%rowtype;
  v_role text;
begin
  if v_user_id is null then
    raise exception 'Authentification requise pour accéder à l’organisme de formation.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select o.* into v_organisation
  from public.of_organisation_membres m
  join public.of_organisations o on o.id = m.organisation_id
  where m.user_id = v_user_id and m.statut = 'actif'
  order by m.created_at asc
  limit 1;

  if found then
    select m.role into v_role
    from public.of_organisation_membres m
    where m.organisation_id = v_organisation.id
      and m.user_id = v_user_id
      and m.statut = 'actif'
    limit 1;
    return to_jsonb(v_organisation) || jsonb_build_object('role', v_role);
  end if;

  insert into public.of_organisations (owner_id, nom)
  values (
    v_user_id,
    coalesce(
      nullif(auth.jwt() -> 'user_metadata' ->> 'organisation', ''),
      nullif(auth.jwt() -> 'user_metadata' ->> 'full_name', ''),
      'Mon organisme de formation'
    )
  )
  returning * into v_organisation;

  return to_jsonb(v_organisation) || jsonb_build_object('role', 'administrateur');
end;
$$;

revoke all on function public.of_get_or_create_organisation() from public, anon;
grant execute on function public.of_get_or_create_organisation() to authenticated;
