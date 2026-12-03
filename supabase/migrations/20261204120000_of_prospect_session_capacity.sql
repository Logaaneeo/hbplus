-- Empêche de dépasser la capacité d'une session lors de l'affectation commerciale d'un prospect.
create or replace function public.of_validate_opportunite_details()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contact_user uuid;
  v_opportunity_user uuid;
  v_opportunity_contact bigint;
  v_session_org uuid;
  v_session_status text;
  v_capacity integer;
  v_used integer;
begin
  if new.utilisateur_id is distinct from auth.uid() then
    raise exception 'Utilisateur OF invalide.';
  end if;

  if not public.of_is_member(new.organisation_id) then
    raise exception 'Accès à cet organisme de formation refusé.';
  end if;

  select c.utilisateur_id into v_contact_user
  from public.contacts c where c.id = new.contact_id;

  if v_contact_user is distinct from auth.uid() then
    raise exception 'Le contact prospect est introuvable ou inaccessible.';
  end if;

  select o.utilisateur_id, r.contact_id
    into v_opportunity_user, v_opportunity_contact
  from public.crm_opportunites o
  join public.crm_relations r on r.id = o.relation_id
  where o.id = new.opportunite_id;

  if v_opportunity_user is distinct from auth.uid()
     or v_opportunity_contact is distinct from new.contact_id then
    raise exception 'L’opportunité CRM ne correspond pas au contact prospect.';
  end if;

  if new.session_id is not null then
    select s.organisation_id, s.statut, s.capacite
      into v_session_org, v_session_status, v_capacity
    from public.of_sessions s
    where s.id = new.session_id
    for update;

    if v_session_org is distinct from new.organisation_id then
      raise exception 'La session sélectionnée ne dépend pas de cet organisme.';
    end if;

    if v_session_status not in ('planifiee','ouverte','en_cours') then
      raise exception 'Cette session n’est plus disponible pour une affectation.';
    end if;

    if v_capacity is not null then
      select
        (select count(*) from public.of_inscriptions i
          where i.session_id = new.session_id and i.statut <> 'annulee')
        +
        (select count(*) from public.of_opportunite_details d
          join public.crm_opportunites o on o.id = d.opportunite_id
          where d.session_id = new.session_id
            and d.opportunite_id <> new.opportunite_id
            and o.qualification <> 'archive')
      into v_used;

      if coalesce(v_used, 0) >= v_capacity then
        raise exception 'Cette session a atteint sa capacité maximale.';
      end if;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;
