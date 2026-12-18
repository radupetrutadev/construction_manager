begin;

alter table public.site_tasks add column start_day date check (start_day <= deadline);
grant insert(start_day), update(start_day) on public.site_tasks to authenticated;

alter table public.projects
  add column contract_value numeric(15,2) check (contract_value > 0 and contract_value < 'Infinity'),
  add column remaining_cost numeric(15,2) check (remaining_cost >= 0 and remaining_cost < 'Infinity'),
  add column client_id uuid references auth.users on delete set null,
  add column client_email text,
  add column client_files uuid[] not null default '{}',
  add column version integer not null default 0;
-- The original table-wide INSERT grant would allow a manager to bypass the sharing RPC.
revoke insert on public.projects from authenticated;
grant insert(company_id,name,location,lead,budget,deadline,progress),
  update(contract_value,remaining_cost) on public.projects to authenticated;
create index projects_client on public.projects(client_id) where client_id is not null;

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  created_at timestamptz not null default clock_timestamp(),
  code text not null check(length(trim(code)) between 1 and 60),
  customer text not null check(length(trim(customer)) between 1 and 160),
  name text not null check(length(trim(name)) between 1 and 160),
  location text not null check(length(trim(location)) between 1 and 160),
  notes text not null default '' check(length(notes)<=4000),
  valid_until date not null,
  vat numeric(5,2) not null check(vat between 0 and 100),
  items jsonb not null,
  status text not null default 'draft' check(status in ('draft','issued','accepted','declined')),
  issued_on date,
  decision_ref text,
  decided_at timestamptz,
  decided_by uuid,
  project_id uuid unique,
  client_id uuid references auth.users on delete set null,
  client_email text,
  version integer not null default 0,
  unique(company_id,code),
  foreign key(company_id,project_id) references public.projects(company_id,id)
);
create index estimates_company on public.estimates(company_id,created_at desc);
create index estimates_client on public.estimates(client_id) where client_id is not null;
alter table public.estimates enable row level security;
revoke all on public.estimates from public, anon, authenticated;
grant select, insert(company_id,code,customer,name,location,notes,valid_until,vat,items),
  update(code,customer,name,location,notes,valid_until,vat,items) on public.estimates to authenticated;
create policy read_estimates on public.estimates for select to authenticated
  using(private.access_company(company_id));
create policy create_draft on public.estimates for insert to authenticated
  with check(status='draft' and private.access_company(company_id,true));
create policy edit_draft on public.estimates for update to authenticated
  using(status='draft' and private.access_company(company_id,true))
  with check(status='draft' and private.access_company(company_id,true));

create function private.check_estimate() returns trigger language plpgsql set search_path='' as $$
declare
  item jsonb; qty numeric; price numeric; cost numeric;
  net numeric := 0; budget numeric := 0;
begin
  if tg_op='UPDATE' then
    new.version := old.version + 1;
    if new.items = old.items then return new; end if;
  end if;
  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) not between 1 and 100 then
    raise exception 'Adaugă între 1 și 100 de poziții.';
  end if;
  for item in select value from jsonb_array_elements(new.items) loop
    if (jsonb_typeof(item->'name')='string' and length(trim(item->>'name')) between 1 and 160
      and jsonb_typeof(item->'unit')='string' and length(trim(item->>'unit')) between 1 and 20
      and jsonb_typeof(item->'quantity')='number' and jsonb_typeof(item->'price')='number'
      and jsonb_typeof(item->'cost')='number') is not true then
      raise exception 'Poziție incompletă.';
    end if;
    qty := (item->>'quantity')::numeric;
    price := (item->>'price')::numeric;
    cost := (item->>'cost')::numeric;
    if qty not between 0.001 and 999999 or qty<>round(qty,3)
      or price not between 0 and 999999 or price<>round(price,2)
      or cost not between 0 and 999999 or cost<>round(cost,2) then
      raise exception 'Verifică prețurile și cantitățile.';
    end if;
    net := net + round(qty*price,2);
    budget := budget + round(qty*cost,2);
  end loop;
  if net not between 0.01 and 999999999.99 or budget not between 0.01 and 999999999.99 then
    raise exception 'Costul și valoarea devizului trebuie să fie pozitive și sub un miliard de lei.';
  end if;
  return new;
end $$;
create trigger check_estimate before insert or update on public.estimates
  for each row execute function private.check_estimate();

create function private.project_revision() returns trigger language plpgsql set search_path='' as $$
begin
  if old.contract_value is distinct from new.contract_value then
    if exists(select from public.estimates e where e.project_id=old.id) then
      raise exception 'Valoarea este stabilită prin deviz. Înregistrează lucrările suplimentare separat.';
    end if;
  end if;
  new.version := old.version + 1;
  return new;
end $$;
create trigger project_revision before update on public.projects
  for each row execute function private.project_revision();

-- Serialise replies and conversion. A stale copy can never approve a different revision.
create function public.estimate_action(estimate_id uuid, expected integer, operation text, payload jsonb default '{}')
returns uuid language plpgsql security definer set search_path='' as $$
declare
  e public.estimates;
  today date := (now() at time zone 'Europe/Bucharest')::date;
  ref text; result uuid; net numeric; budget numeric;
begin
  select * into e from public.estimates
    where id=estimate_id and case when operation in ('client_accept','client_decline')
      then client_id=auth.uid() else private.access_company(company_id,true) end for update;
  if not found or auth.uid() is null then raise exception 'Acces refuzat.'; end if;
  if e.version is distinct from expected then raise exception 'Deviz modificat. Reîncarcă pagina.'; end if;
  if operation='issue' and e.status='draft' then
    if e.valid_until < today then raise exception 'Actualizează valabilitatea devizului.'; end if;
    update public.estimates set status='issued', issued_on=today where id=e.id;
  elsif operation in ('accept','decline','client_accept','client_decline') and e.status='issued' then
    if operation in ('accept','client_accept') and e.valid_until < today then
      raise exception 'Oferta a expirat.';
    end if;
    ref := case when operation in ('client_accept','client_decline')
      then 'Portal · ' || e.client_email else trim(payload->>'reference') end;
    if length(coalesce(ref,'')) not between 1 and 320 then raise exception 'Adaugă referința deciziei.'; end if;
    update public.estimates set
      status=case when operation in ('accept','client_accept') then 'accepted' else 'declined' end,
      decision_ref=ref, decided_at=now(), decided_by=auth.uid() where id=e.id;
  elsif operation='convert' and e.status='accepted' and e.project_id is null then
    if coalesce(trim(payload->>'lead'),'')='' then raise exception 'Completează responsabilul.'; end if;
    select sum(round((i->>'quantity')::numeric*(i->>'price')::numeric,2)),
           sum(round((i->>'quantity')::numeric*(i->>'cost')::numeric,2))
      into net,budget from jsonb_array_elements(e.items) as i;
    insert into public.projects(company_id,name,location,lead,deadline,budget,contract_value)
      values(e.company_id,e.name,e.location,trim(payload->>'lead'),(payload->>'deadline')::date,budget,net)
      returning id into result;
    update public.estimates set project_id=result where id=e.id;
    return result;
  else
    raise exception 'Operațiune indisponibilă pentru acest deviz.';
  end if;
  return e.id;
end $$;

-- A null address revokes access. Sharing an estimate never grants access to the site.
create function public.share_client(resource text, target uuid, expected integer, address text, files uuid[] default '{}')
returns void language plpgsql security definer set search_path='' as $$
declare
  org uuid; revision integer; recipient uuid; email_address text;
begin
  if resource='estimate' then
    select company_id,version into org,revision from public.estimates
      where id=target and status<>'draft' and private.access_company(company_id,true) for update;
  elsif resource='project' then
    select company_id,version into org,revision from public.projects
      where id=target and private.access_company(company_id,true) for update;
  end if;
  if not exists(select from public.members where user_id=auth.uid() and company_id=org and role='admin') then
    raise exception 'Acces refuzat.';
  end if;
  if expected is distinct from revision then raise exception 'Date modificate. Reîncarcă pagina.'; end if;
  if address is not null then
    select id,email into recipient,email_address from auth.users
      where lower(email)=lower(trim(address)) and email_confirmed_at is not null;
    if recipient is null then raise exception 'Clientul trebuie să aibă un cont cu e-mail confirmat.'; end if;
    if exists(select from public.members where company_id=org and user_id=recipient) then
      raise exception 'Alege un cont de client din afara companiei.';
    end if;
  end if;
  if resource='estimate' then
    update public.estimates set client_id=recipient,client_email=email_address where id=target;
  else
    if recipient is null then files := '{}'; end if;
    if exists(select from unnest(files) as f where not exists(
      select from public.documents d where d.company_id=org and d.project_id=target and d.id=f)) then
      raise exception 'Documentul nu aparține șantierului.';
    end if;
    update public.projects set client_id=recipient,client_email=email_address,client_files=files where id=target;
  end if;
end $$;

-- Only the explicitly listed keys are ever sent to customers, even when the schema grows.
create function public.client_feed() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'offers',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',e.id,'company',c.name,'code',e.code,'customer',e.customer,'name',e.name,'location',e.location,
        'notes',e.notes,'valid_until',e.valid_until,'issued_on',e.issued_on,'vat',e.vat,
        'status',e.status,'version',e.version,'decided_at',e.decided_at,
        'items',(select jsonb_agg(jsonb_build_object('name',i->'name','unit',i->'unit',
          'quantity',i->'quantity','price',i->'price') order by n)
          from jsonb_array_elements(e.items) with ordinality as lines(i,n))
      ) order by e.created_at desc)
      from public.estimates e join public.companies c on c.id=e.company_id
      where e.client_id=auth.uid() and e.status<>'draft'
    ),'[]'::jsonb),
    'sites',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',p.id,'company',c.name,'name',p.name,'location',p.location,'progress',p.progress,'deadline',p.deadline,
        'files',coalesce((select jsonb_agg(jsonb_build_object('name',d.name,'path',d.path) order by d.created_at desc)
          from public.documents d where d.project_id=p.id and d.company_id=p.company_id and d.id=any(p.client_files)),'[]'::jsonb)
      ) order by p.created_at desc)
      from public.projects p join public.companies c on c.id=p.company_id where p.client_id=auth.uid()
    ),'[]'::jsonb)
  )
$$;

create function private.client_file(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.documents d join public.projects p
    on p.id=d.project_id and p.company_id=d.company_id
    where d.path=object_name and p.client_id=auth.uid() and d.id=any(p.client_files))
$$;
revoke all on function private.check_estimate(), private.project_revision(), private.client_file(text),
  public.share_client, public.client_feed(), public.estimate_action from public, anon, authenticated;
grant execute on function private.client_file(text), public.share_client, public.client_feed(),
  public.estimate_action to authenticated;
create policy shared_client_read on storage.objects for select to authenticated using (
  bucket_id='site-documents' and private.client_file(name)
);
commit;
