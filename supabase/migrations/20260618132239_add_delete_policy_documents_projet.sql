create policy "Enable delete for authenticated users only" on public.documents_projet
  for delete to authenticated
  using (true);;
