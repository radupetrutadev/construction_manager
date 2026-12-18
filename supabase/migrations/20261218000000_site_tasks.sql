-- Site work and defects may reference evidence and materials from their own site only.
begin;
alter table public.purchases add unique (company_id, project_id, id);
alter table public.documents add unique (company_id, project_id, id);

create table public.site_tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 160),
  kind text not null check (kind in ('task','defect')),
  assignee text not null check (length(trim(assignee)) between 1 and 160),
  area text not null default '' check (length(area) <= 160),
  deadline date not null,
  priority text not null check (priority in ('normal','urgent')),
  details text not null default '' check (length(details) <= 4000),
  purchase_id uuid,
  document_id uuid,
  status text not null default 'open' check (status in ('open','working','review','closed')),
  note text not null default '' check (length(note) <= 4000),
  version integer not null default 0,
  created_at timestamptz not null default clock_timestamp(),
  unique(company_id,id),
  foreign key (company_id,project_id) references public.projects(company_id,id),
  foreign key (company_id,project_id,purchase_id) references public.purchases(company_id,project_id,id),
  foreign key (company_id,project_id,document_id) references public.documents(company_id,project_id,id)
);
create index on public.site_tasks (company_id,created_at desc,id);

create table public.task_events (
  company_id uuid not null,
  task_id uuid not null,
  version integer not null,
  actor uuid not null,
  snapshot jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (company_id,task_id,version),
  foreign key (company_id,task_id) references public.site_tasks(company_id,id)
);

alter table public.site_tasks enable row level security;
alter table public.task_events enable row level security;
revoke all on public.site_tasks, public.task_events from public, anon, authenticated;
grant select on public.site_tasks, public.task_events to authenticated;
grant insert (company_id,project_id,name,kind,assignee,area,deadline,priority,details,purchase_id,document_id),
      update (name,kind,assignee,area,deadline,priority,details,purchase_id,document_id,status,note)
  on public.site_tasks to authenticated;
create policy read_tasks on public.site_tasks for select to authenticated
  using (private.access_company(company_id));
create policy read_task_events on public.task_events for select to authenticated
  using (private.access_company(company_id));
create policy create_tasks on public.site_tasks for insert to authenticated
  with check (private.access_company(company_id,true) and status='open' and version=0);
create policy update_tasks on public.site_tasks for update to authenticated
  using (private.access_company(company_id,true))
  with check (private.access_company(company_id,true));

create function private.check_site_task() returns trigger language plpgsql set search_path='' as $$
begin
  if new.status=old.status then
    if old.status not in ('open','working') then
      raise exception 'Redeschide sarcina înainte de modificare.';
    end if;
    new.note := '';
  else
    if not ((old.status='open' and new.status='working')
      or (old.status='working' and new.status='review')
      or (old.status='review' and new.status in ('closed','working'))
      or (old.status='closed' and new.status='working')) then
      raise exception 'Etapă invalidă pentru sarcină.';
    end if;
    if (to_jsonb(new)-'status'-'note') is distinct from (to_jsonb(old)-'status'-'note') then
      raise exception 'Modifică datele separat de schimbarea etapei.';
    end if;
    if new.status='review' or (new.status='working' and old.status<>'open') then
      if trim(new.note)='' or new.note=old.note then
        raise exception 'Adaugă o notă nouă pentru această etapă.';
      end if;
    else
      new.note := '';
    end if;
  end if;
  new.version := old.version + 1;
  return new;
end $$;
create trigger check_site_task before update on public.site_tasks
  for each row execute function private.check_site_task();

create function private.log_site_task() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.task_events(company_id,task_id,version,actor,snapshot)
  values (new.company_id,new.id,new.version,auth.uid(),to_jsonb(new));
  return new;
end $$;
revoke all on function private.log_site_task(), private.check_site_task() from public, anon, authenticated;
create trigger log_site_task after insert or update on public.site_tasks
  for each row execute function private.log_site_task();
commit;
