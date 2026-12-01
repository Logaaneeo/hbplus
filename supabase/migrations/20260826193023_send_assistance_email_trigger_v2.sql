create or replace function public.notify_assistance_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_message text;
begin
  v_type := case new.type
    when 'support' then 'SAV'
    when 'idee' then 'Idée'
    when 'bug' then 'Bug'
    else 'Assistance'
  end;

  v_message := concat(
    'Sujet : ', coalesce(new.sujet, ''), E'\n\n',
    coalesce(new.message, ''),
    case when new.type = 'bug' and coalesce(new.metadata->>'attendu', '') <> '' then E'\n\nComportement attendu :\n' || (new.metadata->>'attendu') else '' end,
    case when new.type = 'bug' and coalesce(new.metadata->>'url', '') <> '' then E'\n\nURL :\n' || (new.metadata->>'url') else '' end,
    case when new.type = 'bug' and coalesce(new.metadata->>'user_agent', '') <> '' then E'\n\nNavigateur / appareil :\n' || (new.metadata->>'user_agent') else '' end
  );

  perform net.http_post(
    url := 'https://cqgicpvtrofzuizckfwi.supabase.co/functions/v1/send-feedback',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-hb-trigger', 'hb_trg_4d4a7a6ef4c84e1f9f67c2db4d93d6e2'
    ),
    body := jsonb_build_object(
      'type', v_type,
      'message', v_message,
      'page', coalesce(new.page, 'HB+'),
      'utilisateur_email', coalesce(new.email, 'Non renseigné')
    )
  );

  return new;
end;
$$;;
