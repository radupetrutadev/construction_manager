-- Apply once to a new Supabase project. No demo records are inserted.
begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create table public.members (
  company_id uuid references public.companies on delete cascade,
  user_id uuid references auth.users on delete cascade,
  email text not null,
  role text not null check(role in ('admin','manager','viewer')),
  primary key(company_id,user_id)
);

create function private.access_company(org uuid, write_access boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.members where company_id=org and user_id=auth.uid()
    and (not write_access or role in ('admin','manager')));
$$;
revoke all on function private.access_company from public;
grant execute on function private.access_company to authenticated;

create function public.create_company(company_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  insert into public.companies(name) values(trim(company_name)) returning id into org;
  insert into public.members(company_id,user_id,email,role)
    select org,id,email,'admin' from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if not found then raise exception 'Confirmă adresa de e-mail.'; end if;
  return org;
end $$;

-- Existing verified users only. The founding administrator cannot be demoted.
create function public.manage_member(org uuid, address text, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if not exists (select from public.members where company_id=org and user_id=auth.uid() and role='admin')
    or new_role is null or new_role not in ('manager','viewer','remove')
    then raise exception 'Acces refuzat.'; end if;
  if new_role='remove' then
    delete from public.members where company_id=org and lower(email)=lower(trim(address)) and role<>'admin';
    if not found then raise exception 'Membru inexistent sau protejat.'; end if;
    return;
  end if;
  select id into target from auth.users where lower(email)=lower(trim(address)) and email_confirmed_at is not null;
  if target is null or target=auth.uid() then raise exception 'Este necesar un alt cont confirmat.'; end if;
  insert into public.members(company_id,user_id,email,role) values(org,target,lower(trim(address)),new_role)
    on conflict(company_id,user_id) do update set role=excluded.role, email=excluded.email
    where members.role<>'admin';
end $$;
revoke all on function public.create_company, public.manage_member from public, anon;
grant execute on function public.create_company, public.manage_member to authenticated;
alter table public.companies enable row level security;
alter table public.members enable row level security;
revoke all on public.companies, public.members from public, anon, authenticated;
grant select on public.companies, public.members to authenticated;
create policy read_companies on public.companies for select to authenticated using (private.access_company(id));
create policy read_members on public.members for select to authenticated using (private.access_company(company_id));

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  name text not null check(trim(name)<>''),
  location text not null check(trim(location)<>''),
  lead text not null,
  budget numeric(15,2) not null check(budget>0),
  progress integer not null default 0 check(progress between 0 and 100),
  deadline date not null,
  unique(company_id,id)
);
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  name text not null check(trim(name)<>''),
  contact text not null default '',
  unique(company_id,id), unique(company_id,name)
);
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  name text not null check(trim(name)<>''),
  unit text not null check(trim(unit)<>''),
  quantity numeric(12,3) not null check(quantity>0),
  needed date not null,
  status text not null default 'requested' check(status in ('requested','approved','ordered','delivered','invoiced','paid','rejected')),
  quote_id uuid,
  received numeric(12,3) check(received>0),
  consumed numeric(12,3) not null default 0 check(consumed>=0 and consumed<=coalesce(received,0)),
  invoice text check(trim(invoice)<>''),
  billed_qty numeric(12,3) check(billed_qty>0),
  billed_price numeric(12,2) check(billed_price>0),
  billed_date date,
  review text,
  version int not null default 0,
  unique(company_id,id),
  foreign key(company_id,project_id) references public.projects(company_id,id)
);
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  purchase_id uuid not null,
  supplier_id uuid not null,
  price numeric(12,2) not null check(price>0),
  unique(company_id,purchase_id,id),
  unique(company_id,purchase_id,supplier_id),
  foreign key(company_id,purchase_id) references public.purchases(company_id,id),
  foreign key(company_id,supplier_id) references public.suppliers(company_id,id)
);
alter table public.purchases add foreign key(company_id,id,quote_id)
  references public.quotes(company_id,purchase_id,id);
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  name text not null check(trim(name)<>''),
  kind text not null check(kind in ('income','expense')),
  amount numeric(15,2) not null check(amount>0),
  day date not null,
  foreign key(company_id,project_id) references public.projects(company_id,id)
);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  day date not null,
  workers int not null check(workers>=0),
  name text not null check(trim(name)<>''),
  foreign key(company_id,project_id) references public.projects(company_id,id)
);
create table public.people (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  name text not null check(trim(name)<>''),
  job text not null,
  unique(company_id,id)
);
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  person_id uuid not null,
  day date not null,
  hours numeric(4,2) not null check(hours>0 and hours<=24),
  unique(company_id,person_id,day,project_id),
  foreign key(company_id,person_id) references public.people(company_id,id),
  foreign key(company_id,project_id) references public.projects(company_id,id)
);
create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  name text not null check(trim(name)<>''),
  code text not null check(trim(code)<>''),
  service date not null,
  unique(company_id,code),
  foreign key(company_id,project_id) references public.projects(company_id,id)
);
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  name text not null check(trim(name)<>''),
  path text not null unique check(path=company_id::text||'/'||id::text),
  foreign key(company_id,project_id) references public.projects(company_id,id)
);
create table public.purchase_history (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  purchase_id uuid not null,
  actor uuid default auth.uid(),
  snapshot jsonb not null,
  foreign key(company_id,purchase_id) references public.purchases(company_id,id)
);

-- Append-only by default. Scope all relationships to the same organization.
do $$
declare t text;
begin
  foreach t in array array['projects','reports','suppliers','purchases','quotes','entries','people','shifts','equipment','documents','purchase_history'] loop
    execute format('alter table public.%I add column created_at timestamptz not null default clock_timestamp()',t);
    execute format('create index on public.%I(company_id,created_at desc)',t);
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy company_read on public.%I for select to authenticated using(private.access_company(company_id))',t);
    if t<>'purchase_history' then
      execute format('grant insert on public.%I to authenticated',t);
      execute format('create policy company_insert on public.%I for insert to authenticated with check(private.access_company(company_id,true))',t);
    end if;
    if t in ('projects','purchases','equipment') then
      execute format('create policy company_update on public.%I for update to authenticated using(private.access_company(company_id,true)) with check(private.access_company(company_id,true))',t);
    end if;
  end loop;
end $$;
grant update(progress) on public.projects to authenticated;
grant update(project_id,service) on public.equipment to authenticated;
grant update(status,quote_id,received,consumed,invoice,billed_qty,billed_price,billed_date,review) on public.purchases to authenticated;

create function private.check_purchase() returns trigger language plpgsql set search_path='' as $$
declare agreed numeric;
begin
  if tg_op='INSERT' then
    if new.status<>'requested' or new.version<>0 then raise exception 'Cerere invalidă.'; end if;
  else
    new.version:=old.version+1;
    if new.consumed<>old.consumed then
      if new.consumed<=old.consumed or (to_jsonb(new)-'consumed'-'version')<>(to_jsonb(old)-'consumed'-'version')
        then raise exception 'Consum invalid.'; end if;
      return new;
    end if;
    if not ((old.status='requested' and new.status in ('approved','rejected'))
      or (old.status='approved' and new.status='ordered')
      or (old.status='ordered' and new.status='delivered')
      or (old.status='delivered' and new.status='invoiced')
      or (old.status='invoiced' and new.status='paid')) then raise exception 'Etapă invalidă.'; end if;
    if (old.quote_id is not null and old.quote_id is distinct from new.quote_id)
      or (old.received is not null and old.received is distinct from new.received)
      or (old.status='invoiced' and row(old.invoice,old.billed_price,old.billed_qty,old.billed_date)
        is distinct from row(new.invoice,new.billed_price,new.billed_qty,new.billed_date))
      then raise exception 'Datele confirmate nu pot fi modificate.'; end if;
  end if;
  if (new.quote_id is not null)<>(new.status in ('ordered','delivered','invoiced','paid'))
    or (new.received is not null)<>(new.status in ('delivered','invoiced','paid'))
    or num_nonnulls(new.invoice,new.billed_qty,new.billed_price,new.billed_date) <>
      (case when new.status in ('invoiced','paid') then 4 else 0 end)
    or (new.review is not null and new.status<>'paid') then raise exception 'Date incompatibile cu etapa.'; end if;
  if new.status='paid' then
    select price into strict agreed from public.quotes where id=new.quote_id;
    if (new.billed_qty<>new.received or new.billed_qty<>new.quantity or agreed<>new.billed_price)
      and coalesce(trim(new.review),'')='' then raise exception 'Justifică diferențele înainte de plată.'; end if;
  end if;
  return new;
end $$;
create trigger check_purchase before insert or update on public.purchases for each row execute function private.check_purchase();

create function private.check_quote() returns trigger language plpgsql set search_path='' as $$
begin
  perform from public.purchases where id=new.purchase_id and company_id=new.company_id and status='approved' for update;
  if not found then raise exception 'Cererea nu este în etapa de ofertare.'; end if;
  return new;
end $$;
create trigger check_quote before insert on public.quotes for each row execute function private.check_quote();

create function private.record_purchase() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.purchase_history(company_id,purchase_id,snapshot) values(new.company_id,new.id,to_jsonb(new));
  return new;
end $$;
create trigger record_purchase after insert or update on public.purchases for each row execute function private.record_purchase();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('site-documents','site-documents',false,5242880,array['application/pdf','image/png','image/jpeg']);
create policy site_upload on storage.objects for insert to authenticated with check (
  bucket_id='site-documents' and exists(select from public.members m where m.user_id=auth.uid()
  and m.role in ('admin','manager') and m.company_id::text=split_part(name,'/',1))
);
create policy site_read on storage.objects for select to authenticated using (
  bucket_id='site-documents' and exists(select from public.documents d where d.path=objects.name)
);
commit;
