
ALTER TABLE public.user_settings
ADD COLUMN IF NOT EXISTS derniere_popup_decharge date;
;
