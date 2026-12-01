drop function if exists public.create_crm_opportunity_with_missions(
  bigint,
  text,
  text,
  timestamptz,
  boolean,
  jsonb
);

create function public.create_crm_opportunity_with_missions(
  p_relation_id bigint,
  p_qualification text default 'prospecter',
  p_next_action text default null,
  p_next_action_at timestamptz default null,
  p_next_action_source text default null,
  p_mark_as_new boolean default false,
  p_missions jsonb default '[]'::jsonb
)
returns public.crm_opportunites
language plpgsql
set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_opportunity public.crm_opportunites%rowtype;
  v_mission jsonb;
  v_total_ht numeric := 0;
  v_position integer := 0;
  v_quantity numeric;
  v_price_ht numeric;
  v_vat_rate numeric;
  v_catalogue_id bigint;
  v_reference text;
  v_name text;
  v_description text;
  v_unit text;
  v_next_action text;
  v_next_action_source text;
begin
  if v_user_id is null then
    raise exception 'Utilisateur non connecté';
  end if;

  if p_relation_id is null or not exists (
    select 1
    from public.crm_relations r
    where r.id = p_relation_id
      and r.utilisateur_id = v_user_id
  ) then
    raise exception 'Relation commerciale invalide';
  end if;

  if coalesce(p_qualification, 'prospecter') not in (
    'prospecter',
    'devis',
    'a_relancer',
    'a_planifier',
    'planifie',
    'termine',
    'archive'
  ) then
    raise exception 'Qualification CRM invalide';
  end if;

  if jsonb_typeof(coalesce(p_missions, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_missions, '[]'::jsonb)) = 0 then
    raise exception 'Ajoute au moins une prestation avant de créer l’opportunité.';
  end if;

  v_next_action :=
    nullif(
      btrim(
        coalesce(p_next_action, '')
      ),
      ''
    );

  if v_next_action is null then
    v_next_action_source := null;
  elsif p_next_action_source in ('manual', 'rule', 'brain') then
    v_next_action_source := p_next_action_source;
  else
    v_next_action_source := 'manual';
  end if;

  insert into public.crm_opportunites (
    utilisateur_id,
    relation_id,
    catalogue_id,
    prestation,
    montant,
    qualification,
    prochaine_action,
    prochaine_action_at,
    prochaine_action_source,
    est_nouveau,
    nouveau_at,
    updated_at
  ) values (
    v_user_id,
    p_relation_id,
    null,
    null,
    null,
    coalesce(p_qualification, 'prospecter'),
    v_next_action,
    p_next_action_at,
    v_next_action_source,
    coalesce(p_mark_as_new, false),
    case
      when coalesce(p_mark_as_new, false)
        then now()
      else null
    end,
    now()
  )
  returning * into v_opportunity;

  for v_mission in
    select value
    from jsonb_array_elements(p_missions)
  loop
    v_position := v_position + 1;

    v_catalogue_id :=
      nullif(
        coalesce(
          v_mission->>'catalogId',
          v_mission->>'catalogueId',
          v_mission->>'id'
        ),
        ''
      )::bigint;

    v_reference :=
      nullif(
        upper(
          btrim(
            coalesce(
              v_mission->>'reference',
              ''
            )
          )
        ),
        ''
      );

    v_name :=
      btrim(
        coalesce(
          v_mission->>'name',
          ''
        )
      );

    v_description :=
      nullif(
        btrim(
          coalesce(
            v_mission->>'description',
            ''
          )
        ),
        ''
      );

    v_unit :=
      nullif(
        btrim(
          coalesce(
            v_mission->>'unit',
            ''
          )
        ),
        ''
      );

    v_quantity :=
      coalesce(
        nullif(
          v_mission->>'quantity',
          ''
        )::numeric,
        1
      );

    v_price_ht :=
      coalesce(
        nullif(
          v_mission->>'priceHt',
          ''
        )::numeric,
        0
      );

    v_vat_rate :=
      coalesce(
        nullif(
          v_mission->>'vatRate',
          ''
        )::numeric,
        0
      );

    if v_name = '' then
      raise exception 'Une mission possède un nom invalide.';
    end if;

    if v_quantity <= 0 then
      raise exception 'Quantité invalide pour %.', v_name;
    end if;

    if v_price_ht < 0 then
      raise exception 'Prix invalide pour %.', v_name;
    end if;

    if v_vat_rate < 0 then
      raise exception 'TVA invalide pour %.', v_name;
    end if;

    insert into public.crm_opportunite_lignes (
      utilisateur_id,
      opportunite_id,
      catalogue_id,
      position,
      reference,
      nom,
      description,
      quantite,
      unite,
      prix_unitaire_ht,
      taux_tva,
      updated_at
    ) values (
      v_user_id,
      v_opportunity.id,
      v_catalogue_id,
      v_position,
      v_reference,
      v_name,
      v_description,
      v_quantity,
      v_unit,
      v_price_ht,
      v_vat_rate,
      now()
    );

    v_total_ht :=
      v_total_ht +
      (
        v_quantity *
        v_price_ht
      );
  end loop;

  update public.crm_opportunites
  set montant = round(v_total_ht, 2),
      updated_at = now()
  where id = v_opportunity.id
    and utilisateur_id = v_user_id
  returning *
  into v_opportunity;

  return v_opportunity;
end;
$function$;;
