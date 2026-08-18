
CREATE TABLE IF NOT EXISTS public.feedbacks (
  id bigint generated always as identity primary key,
  utilisateur_id uuid references auth.users(id) on delete set null,
  type text check (type in ('Bug', 'Idée', 'Amélioration', 'Autre')),
  message text not null,
  page text,
  created_at timestamptz default now()
);
ALTER TABLE public.feedbacks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can insert feedback" ON public.feedbacks FOR INSERT WITH CHECK (auth.uid() = utilisateur_id);
GRANT INSERT ON public.feedbacks TO authenticated;
;
