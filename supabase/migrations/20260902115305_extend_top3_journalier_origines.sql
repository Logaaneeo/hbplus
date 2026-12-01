alter table public.top3_journalier
  drop constraint if exists top3_journalier_origine_check;

alter table public.top3_journalier
  add constraint top3_journalier_origine_check
  check (
    origine = any (
      array[
        'initial'::text,
        'brain'::text,
        'utilisatrice'::text,
        'imprevu'::text,
        'allegement'::text,
        'historique'::text,
        'decharge'::text,
        'brain_cycle'::text,
        'demo_anonyme'::text
      ]
    )
  );;
