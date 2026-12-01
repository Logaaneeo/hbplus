-- HB+ CRM
-- Remplacement atomique des missions d'une opportunité.
-- Miroir de la fonction déployée en production le 10/09/2026.

create or replace function public.replace_crm_opportunity_missions(
  p_opportunity_id bigint,
  p_missions jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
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
begin
  if v_user_id is null then
    raise exception 'Utilisateur non connecté';
  end if;

  if p_opportunity_id is null or not exists (
    select 1
    from public.crm_opportunites o
    where o.id = p_opportunity_id
      and o.utilisateur_id = v_user_id
  ) then
    raise exception 'Dossier commercial introuvable.';
  end if;

  if jsonb_typeof(
    coalesce(
      p_missions,
      '[]'::jsonb
    )
  ) <> 'array' then
    raise exception 'Format de missions invalide.';
  end if;

  /*
   * Valider toutes les missions AVANT de supprimer
   * les lignes existantes.
   */
  for v_mission in
    select value
    from jsonb_array_elements(
      coalesce(
        p_missions,
        '[]'::jsonb
      )
    )
  loop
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
      raise exception
        'Une mission possède un nom invalide.';
    end if;

    if v_quantity <= 0 then
      raise exception
        'Quantité invalide pour %.',
        v_name;
    end if;

    if v_price_ht < 0 then
      raise exception
        'Prix invalide pour %.',
        v_name;
    end if;

    if v_vat_rate < 0 then
      raise exception
        'TVA invalide pour %.',
        v_name;
    end if;

    if v_catalogue_id is not null
       and not exists (
         select 1
         from public.crm_catalogue c
         where c.id = v_catalogue_id
           and c.utilisateur_id = v_user_id
       ) then
      raise exception
        'Produit ou prestation invalide';
    end if;
  end loop;

  delete from public.crm_opportunite_lignes
  where opportunite_id = p_opportunity_id
    and utilisateur_id = v_user_id;

  for v_mission in
    select value
    from jsonb_array_elements(
      coalesce(
        p_missions,
        '[]'::jsonb
      )
    )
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
      p_opportunity_id,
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
      v_total_ht
      + (v_quantity * v_price_ht);
  end loop;

  update public.crm_opportunites
  set
    montant = round(v_total_ht, 2),
    updated_at = now()
  where id = p_opportunity_id
    and utilisateur_id = v_user_id;

  return jsonb_build_object(
    'totalHT',
    round(v_total_ht, 2),
    'missionCount',
    jsonb_array_length(
      coalesce(
        p_missions,
        '[]'::jsonb
      )
    )
  );
end;
$$;

revoke all
on function public.replace_crm_opportunity_missions(
  bigint,
  jsonb
)
from public;

grant execute
on function public.replace_crm_opportunity_missions(
  bigint,
  jsonb
)
to authenticated;
