create table if not exists public.etapes_projet (
  id uuid primary key default gen_random_uuid(),

  utilisateur_id uuid not null
    references auth.users(id)
    on delete cascade,

  projet_id bigint not null
    references public.projets(id)
    on delete cascade,

  titre text not null,

  ordre integer not null default 0,

  statut text not null default 'a_faire'
    check (
      statut in (
        'a_faire',
        'en_cours',
        'terminee'
      )
    ),

  source text not null default 'utilisatrice'
    check (
      source in (
        'utilisatrice',
        'brain'
      )
    ),

  created_at timestamptz
    not null default now(),

  updated_at timestamptz
    not null default now()
);


create index if not exists
  etapes_projet_projet_id_idx
on public.etapes_projet(projet_id);


create index if not exists
  etapes_projet_user_id_idx
on public.etapes_projet(utilisateur_id);


alter table public.etapes_projet
enable row level security;


drop policy if exists
  "etapes_projet_select_own"
on public.etapes_projet;

create policy
  "etapes_projet_select_own"
on public.etapes_projet
for select
to authenticated
using (
  auth.uid() = utilisateur_id
);


drop policy if exists
  "etapes_projet_insert_own"
on public.etapes_projet;

create policy
  "etapes_projet_insert_own"
on public.etapes_projet
for insert
to authenticated
with check (
  auth.uid() = utilisateur_id
);


drop policy if exists
  "etapes_projet_update_own"
on public.etapes_projet;

create policy
  "etapes_projet_update_own"
on public.etapes_projet
for update
to authenticated
using (
  auth.uid() = utilisateur_id
)
with check (
  auth.uid() = utilisateur_id
);


drop policy if exists
  "etapes_projet_delete_own"
on public.etapes_projet;

create policy
  "etapes_projet_delete_own"
on public.etapes_projet
for delete
to authenticated
using (
  auth.uid() = utilisateur_id
);


grant
  select,
  insert,
  update,
  delete
on public.etapes_projet
to authenticated;
