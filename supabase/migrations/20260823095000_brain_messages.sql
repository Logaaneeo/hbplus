create table if not exists public.brain_messages (
  id uuid primary key default gen_random_uuid(),

  utilisateur_id uuid
    references auth.users(id)
    on delete cascade
    not null,

  role text
    not null
    check (
      role in (
        'user',
        'brain'
      )
    ),

  texte text
    not null,

  created_at timestamptz
    not null
    default now()
);


alter table public.brain_messages
enable row level security;


drop policy if exists
"brain_messages_select_own"
on public.brain_messages;

create policy
"brain_messages_select_own"
on public.brain_messages
for select
to authenticated
using (
  utilisateur_id = auth.uid()
);


drop policy if exists
"brain_messages_insert_own"
on public.brain_messages;

create policy
"brain_messages_insert_own"
on public.brain_messages
for insert
to authenticated
with check (
  utilisateur_id = auth.uid()
);


drop policy if exists
"brain_messages_delete_own"
on public.brain_messages;

create policy
"brain_messages_delete_own"
on public.brain_messages
for delete
to authenticated
using (
  utilisateur_id = auth.uid()
);


create index if not exists
brain_messages_user_created_idx
on public.brain_messages(
  utilisateur_id,
  created_at desc
);


grant select, insert, delete
on table public.brain_messages
to authenticated;
