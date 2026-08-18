
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS upgrade_popup_vu boolean default false;
;
