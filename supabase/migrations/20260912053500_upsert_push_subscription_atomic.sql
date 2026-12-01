begin;

create or replace function public.upsert_push_subscription(
  p_endpoint text,
  p_subscription text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_subscription_json jsonb;
  v_endpoint_json text;
  v_row public.push_subscriptions%rowtype;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_endpoint is null
     or btrim(p_endpoint) = '' then
    raise exception 'Push endpoint required';
  end if;

  if p_subscription is null
     or btrim(p_subscription) = '' then
    raise exception 'Push subscription required';
  end if;

  begin
    v_subscription_json :=
      p_subscription::jsonb;
  exception
    when others then
      raise exception
        'Invalid push subscription JSON';
  end;

  v_endpoint_json :=
    nullif(
      v_subscription_json ->> 'endpoint',
      ''
    );

  if v_endpoint_json is null then
    raise exception
      'Push subscription endpoint missing';
  end if;

  if v_endpoint_json <> p_endpoint then
    raise exception
      'Push endpoint mismatch';
  end if;

  /*
   * L'endpoint représente le navigateur/appareil.
   *
   * S'il existait pour un ancien compte,
   * il est réattribué au compte actuellement
   * authentifié.
   *
   * Cela évite :
   * - les doublons ;
   * - les conflits UNIQUE ;
   * - l'envoi futur de notifications
   *   destinées à l'ancien compte sur ce navigateur.
   */
  insert into public.push_subscriptions (
    user_id,
    endpoint,
    subscription,
    created_at,
    updated_at
  )
  values (
    v_user_id,
    p_endpoint,
    p_subscription,
    now(),
    now()
  )
  on conflict (endpoint)
  do update
  set
    user_id = excluded.user_id,
    subscription = excluded.subscription,
    updated_at = now()
  returning *
  into v_row;

  return jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'user_id', v_row.user_id,
    'endpoint', v_row.endpoint
  );
end;
$$;

revoke all
on function public.upsert_push_subscription(text, text)
from public;

grant execute
on function public.upsert_push_subscription(text, text)
to authenticated;

comment on function
  public.upsert_push_subscription(text, text)
is
'Enregistre atomiquement la subscription Web Push du navigateur courant et rattache son endpoint unique à l''utilisatrice authentifiée.';

commit;
