-- Dossier apprenant central : pièces justificatives liées à une fiche personne.
create table if not exists public.of_dossier_documents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.of_organisations(id) on delete cascade,
  apprenant_id uuid not null,
  categorie text not null default 'autre',
  nom_fichier text not null,
  chemin_stockage text not null,
  type_mime text,
  taille_octets bigint,
  ajoute_par uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (apprenant_id, organisation_id)
    references public.of_apprenants(id, organisation_id) on delete cascade
);
create index if not exists of_dossier_documents_apprenant_idx
  on public.of_dossier_documents(organisation_id, apprenant_id, created_at desc);
alter table public.of_dossier_documents enable row level security;
drop policy if exists of_dossier_documents_select on public.of_dossier_documents;
create policy of_dossier_documents_select on public.of_dossier_documents
for select to authenticated using (public.of_is_member(organisation_id));
drop policy if exists of_dossier_documents_insert on public.of_dossier_documents;
create policy of_dossier_documents_insert on public.of_dossier_documents
for insert to authenticated with check (
  public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif','responsable_pedagogique'])
  and ajoute_par = auth.uid()
  and exists (select 1 from public.of_apprenants a where a.id=apprenant_id and a.organisation_id=organisation_id)
);
drop policy if exists of_dossier_documents_delete on public.of_dossier_documents;
create policy of_dossier_documents_delete on public.of_dossier_documents
for delete to authenticated using (
  public.of_has_role(organisation_id, array['administrateur','gestionnaire_administratif'])
);
grant select, insert, delete on public.of_dossier_documents to authenticated;

drop trigger if exists trg_of_audit_dossier_documents on public.of_dossier_documents;
create trigger trg_of_audit_dossier_documents
after insert or update or delete on public.of_dossier_documents
for each row execute function public.of_record_audit_event();

-- Stockage privé : chemin <user_id>/of/<apprenant_id>/<fichier>.
drop policy if exists of_docs_select on storage.objects;
create policy of_docs_select on storage.objects for select to authenticated
using (bucket_id='documents-projets' and (storage.foldername(name))[1]=auth.uid()::text and (storage.foldername(name))[2]='of');
drop policy if exists of_docs_insert on storage.objects;
create policy of_docs_insert on storage.objects for insert to authenticated
with check (bucket_id='documents-projets' and (storage.foldername(name))[1]=auth.uid()::text and (storage.foldername(name))[2]='of');
drop policy if exists of_docs_delete on storage.objects;
create policy of_docs_delete on storage.objects for delete to authenticated
using (bucket_id='documents-projets' and (storage.foldername(name))[1]=auth.uid()::text and (storage.foldername(name))[2]='of');
