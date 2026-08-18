
ALTER TABLE public.user_settings
ADD COLUMN IF NOT EXISTS pages_tour_vues text DEFAULT '[]';
;
