drop trigger if exists trg_assistance_email on public.assistance_messages;

create trigger trg_assistance_email
after insert on public.assistance_messages
for each row
execute function public.notify_assistance_email();;
