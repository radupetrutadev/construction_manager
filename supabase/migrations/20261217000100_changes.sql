-- Track scope changes independently of payments. Approval records are internal.
begin;
create table public.changes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  name text not null check(trim(name)<>''),
  amount numeric(15,2) not null check(amount>0),
  status text not null default 'proposed' check(status in ('proposed','accepted','done','billed','declined')),
  approval text check(trim(approval)<>''),
  invoice text check(trim(invoice)<>''),
  created_at timestamptz not null default now(),
  foreign key(company_id,project_id) references public.projects(company_id,id),
  check((approval is not null)=(status in ('accepted','done','billed'))),
  check((invoice is not null)=(status='billed'))
);
create index on public.changes(company_id,created_at desc);
alter table public.changes enable row level security;
revoke all on public.changes from public, anon, authenticated;
grant select,insert(company_id,project_id,name,amount),update(status,approval,invoice) on public.changes to authenticated;
create policy read_changes on public.changes for select to authenticated using(private.access_company(company_id));
create policy create_changes on public.changes for insert to authenticated with check(private.access_company(company_id,true) and status='proposed');
create policy update_changes on public.changes for update to authenticated using(private.access_company(company_id,true)) with check(private.access_company(company_id,true));

create function private.check_change() returns trigger language plpgsql set search_path='' as $$
begin
  if (old.status='proposed' and new.status in ('accepted','declined'))
    or (old.status='accepted' and new.status='done' and new.approval=old.approval)
    or (old.status='done' and new.status='billed' and new.approval=old.approval) then return new; end if;
  raise exception 'Tranziție invalidă pentru lucrarea suplimentară.';
end $$;
create trigger check_change before update on public.changes for each row execute function private.check_change();

-- One employee may work at multiple sites. Serialize inserts per employee.
create function private.daily_hours() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not private.access_company(new.company_id,true) then raise exception 'Acces refuzat.'; end if;
  perform from public.people where company_id=new.company_id and id=new.person_id for update;
  if (select coalesce(sum(hours),0) from public.shifts where company_id=new.company_id and person_id=new.person_id and day=new.day)+new.hours>24
    then raise exception 'Pontajul zilnic depășește 24 de ore.'; end if;
  return new;
end $$;
create trigger daily_hours before insert on public.shifts for each row execute function private.daily_hours();
commit;
