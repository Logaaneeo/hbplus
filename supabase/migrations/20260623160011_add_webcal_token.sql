
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS webcal_token text;

-- Générer un token unique pour chaque utilisateur existant
UPDATE public.user_settings 
SET webcal_token = encode(gen_random_bytes(24), 'hex')
WHERE webcal_token IS NULL;
;
