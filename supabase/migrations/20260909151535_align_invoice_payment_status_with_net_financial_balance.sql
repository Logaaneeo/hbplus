create or replace function public.recompute_crm_facture_payment_status(p_facture_id bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_facture public.crm_factures%rowtype;
  v_paid_total numeric(12,2) := 0;
  v_refunded_total numeric(12,2) := 0;
  v_credited_total numeric(12,2) := 0;
  v_net_due numeric(12,2) := 0;
  v_net_paid numeric(12,2) := 0;
  v_last_payment_date date;
  v_next_status text;
begin
  select * into v_facture
  from public.crm_factures
  where id = p_facture_id
  for update;

  if not found then
    return;
  end if;

  -- Brouillons et factures annulées ne sont jamais pilotés par le moteur financier.
  if v_facture.statut in ('draft', 'cancelled') then
    return;
  end if;

  select coalesce(sum(montant), 0), max(date_paiement)
    into v_paid_total, v_last_payment_date
  from public.crm_facture_paiements
  where facture_id = p_facture_id;

  select coalesce(sum(montant), 0)
    into v_refunded_total
  from public.crm_facture_remboursements
  where facture_id = p_facture_id;

  select coalesce(sum(montant_ttc), 0)
    into v_credited_total
  from public.crm_avoirs
  where facture_id = p_facture_id
    and statut in ('issued', 'sent', 'refunded');

  v_net_due := greatest(v_facture.montant_ttc - v_credited_total, 0);
  v_net_paid := greatest(v_paid_total - v_refunded_total, 0);

  if v_net_paid >= v_net_due - 0.005 then
    update public.crm_factures
    set statut = 'paid',
        paid_at = coalesce(v_last_payment_date::timestamptz, paid_at, now()),
        updated_at = now()
    where id = p_facture_id;
  elsif v_facture.statut = 'paid' then
    v_next_status := case
      when v_facture.date_echeance is not null
       and v_facture.date_echeance < current_date
        then 'late'
      else 'sent'
    end;

    update public.crm_factures
    set statut = v_next_status,
        paid_at = null,
        updated_at = now()
    where id = p_facture_id;
  end if;
end;
$$;

create or replace function public.crm_facture_financial_recompute_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_new_facture_id bigint;
  v_old_facture_id bigint;
begin
  if tg_op <> 'DELETE' then
    v_new_facture_id := new.facture_id;
  end if;

  if tg_op <> 'INSERT' then
    v_old_facture_id := old.facture_id;
  end if;

  if v_new_facture_id is not null then
    perform public.recompute_crm_facture_payment_status(v_new_facture_id);
  end if;

  if v_old_facture_id is not null
     and v_old_facture_id is distinct from v_new_facture_id then
    perform public.recompute_crm_facture_payment_status(v_old_facture_id);
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists crm_facture_remboursements_recompute on public.crm_facture_remboursements;
create trigger crm_facture_remboursements_recompute
after insert or update or delete on public.crm_facture_remboursements
for each row execute function public.crm_facture_financial_recompute_trigger();

drop trigger if exists crm_avoirs_recompute_invoice_financial_status on public.crm_avoirs;
create trigger crm_avoirs_recompute_invoice_financial_status
after insert or delete or update of facture_id, statut, montant_ttc on public.crm_avoirs
for each row execute function public.crm_facture_financial_recompute_trigger();

-- Aligne immédiatement les factures déjà existantes sur la nouvelle règle.
do $$
declare
  r record;
begin
  for r in
    select id
    from public.crm_factures
    where statut not in ('draft', 'cancelled')
  loop
    perform public.recompute_crm_facture_payment_status(r.id);
  end loop;
end;
$$;;
