CREATE TABLE IF NOT EXISTS public.legal_acceptances (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  utilisateur_id uuid NOT NULL
    REFERENCES auth.users(id)
    ON DELETE CASCADE,

  document_type text NOT NULL,

  version text NOT NULL,

  contexte text,

  accepted_at timestamptz NOT NULL DEFAULT now(),

  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT legal_acceptances_unique
    UNIQUE (
      utilisateur_id,
      document_type,
      version
    )
);
ALTER TABLE public.legal_acceptances
  ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS
  "Users can read their own legal acceptances"
  ON public.legal_acceptances;
CREATE POLICY
  "Users can read their own legal acceptances"
  ON public.legal_acceptances
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) =
    utilisateur_id
  );
DROP POLICY IF EXISTS
  "Users can insert their own legal acceptances"
  ON public.legal_acceptances;
CREATE POLICY
  "Users can insert their own legal acceptances"
  ON public.legal_acceptances
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) =
    utilisateur_id
  );
GRANT SELECT, INSERT
  ON public.legal_acceptances
  TO authenticated;
GRANT SELECT, INSERT, UPDATE
  ON public.legal_acceptances
  TO service_role;
GRANT USAGE, SELECT
  ON SEQUENCE public.legal_acceptances_id_seq
  TO authenticated, service_role;
