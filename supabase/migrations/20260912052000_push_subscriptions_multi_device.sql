begin;

alter table public.push_subscriptions
  drop constraint if exists push_subscriptions_user_id_key;

alter table public.push_subscriptions
  add column if not exists endpoint text;

update public.push_subscriptions
set endpoint =
  nullif(
    (subscription::jsonb ->> 'endpoint'),
    ''
  )
where endpoint is null;

do $$
begin
  if exists (
    select 1
    from public.push_subscriptions
    where endpoint is null
       or btrim(endpoint) = ''
  ) then
    raise exception
      'Impossible de rendre endpoint obligatoire : certaines subscriptions n''ont pas d''endpoint valide.';
  end if;
end;
$$;

alter table public.push_subscriptions
  alter column endpoint set not null;

alter table public.push_subscriptions
  add constraint push_subscriptions_endpoint_key
  unique (endpoint);

comment on column public.push_subscriptions.endpoint is
'Endpoint Web Push propre à un abonnement navigateur/appareil. Plusieurs abonnements peuvent appartenir au même user_id.';

commit;
