create table if not exists public.assistance_messages (
  id uuid primary key default gen_random_uuid(),

  utilisateur_id uuid
    references auth.users(id)
    on delete cascade
    not null,

  email text,

  type text not null
    check (
      type in (
        'support',
        'idee',
        'bug'
      )
    ),

  page text,

  sujet text,

  message text not null,

  metadata jsonb
    not null
    default '{}'::jsonb,

  statut text
    not null
    default 'nouveau'
    check (
      statut in (
        'nouveau',
        'en_cours',
        'traite',
        'ferme'
      )
    ),

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now()
);


alter table public.assistance_messages
enable row level security;


drop policy if exists
"assistance_insert_own"
on public.assistance_messages;


create policy
"assistance_insert_own"
on public.assistance_messages
for insert
to authenticated
with check (
  auth.uid() = utilisateur_id
);


drop policy if exists
"assistance_select_own"
on public.assistance_messages;


create policy
"assistance_select_own"
on public.assistance_messages
for select
to authenticated
using (
  auth.uid() = utilisateur_id
);


create index if not exists
assistance_messages_utilisateur_idx
on public.assistance_messages(
  utilisateur_id,
  created_at desc
);


create index if not exists
assistance_messages_type_idx
on public.assistance_messages(
  type,
  statut,
  created_at desc
);
