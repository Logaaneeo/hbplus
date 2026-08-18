-- HB+ V4 · Impact des projets

alter table public.projets
add column if not exists impact integer default 3;

update public.projets
set impact = 3
where impact is null;

alter table public.projets
alter column impact set default 3;

alter table public.projets
alter column impact set not null;

alter table public.projets
drop constraint if exists projets_impact_check;

alter table public.projets
add constraint projets_impact_check
check (impact >= 1 and impact <= 5);
