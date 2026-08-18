create policy "Enable update for authenticated users only" on public.evenements
  for update to authenticated
  using (true)
  with check (true);

create policy "Enable delete for authenticated users only" on public.evenements
  for delete to authenticated
  using (true);;
