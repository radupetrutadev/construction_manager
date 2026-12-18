import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
test('tenant boundaries, roles, procurement, audit and document visibility', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const sql = async (q) => (await db.query(q)).rows
  const one = async (q) => (await sql(q))[0]
  const uuid = () => crypto.randomUUID()
  const owner = uuid(),
    viewer = uuid(),
    outsider = uuid()
  await db.exec(`
create role authenticated; create role anon;
create schema auth; create schema storage;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select current_setting('app.uid')::uuid $$;
insert into auth.users values ('${owner}','owner@test.com',now()),('${viewer}','viewer@test.com',now()),('${outsider}','other@test.com',now());
create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;
grant select,insert on storage.objects to authenticated;
`)
  await db.exec(
    (await readFile('supabase/migrations/20261217000000_initial.sql', 'utf8')).replace(
      /^\uFEFF/,
      '',
    ),
  )
  await db.exec(
    (await readFile('supabase/migrations/20261217000100_changes.sql', 'utf8')).replace(
      /^\uFEFF/,
      '',
    ),
  )
  await db.exec(await readFile('supabase/migrations/20261218000000_site_tasks.sql', 'utf8'))
  await db.exec(await readFile('supabase/migrations/20261218000100_commercial.sql', 'utf8'))
  await db.exec('set role anon')
  await assert.rejects(sql('select client_feed()'), /permission denied/)
  await assert.rejects(sql('select * from estimates'), /permission denied/)
  await db.exec('reset role')
  await db.exec('set role authenticated')
  const login = (id) => db.exec("set app.uid='" + id + "'")
  await login(owner)
  const org = (await one("select create_company('Constructor') as id")).id
  const project = (
    await one(
      `insert into projects(company_id,name,location,lead,budget,deadline) values('${org}','A','B','C',10,current_date) returning id`,
    )
  ).id
  await sql(
    `insert into changes(company_id,project_id,name,amount) values('${org}','${project}','Lighting',100)`,
  )
  await assert.rejects(sql("update changes set status='done',approval='test'"), /invalidă/)
  await sql("update changes set status='accepted',approval='Addendum'")
  await sql("update changes set status='done'")
  await sql("update changes set status='billed',invoice='INV-12'")
  const person = (
    await one(
      `insert into people(company_id,name,job) values('${org}','Ana','Engineer') returning id`,
    )
  ).id
  const shift = `insert into shifts(company_id,project_id,person_id,day,hours) values('${org}','${project}','${person}',current_date,15)`
  await sql(shift)
  await assert.rejects(sql(shift), /24 de ore/)
  const supplier = (
    await one(`insert into suppliers(company_id,name) values('${org}','Supplier') returning id`)
  ).id
  const purchase = (
    await one(
      `insert into purchases(company_id,project_id,name,unit,quantity,needed) values('${org}','${project}','Steel','kg',10,current_date) returning id`,
    )
  ).id
  const step = (patch) =>
    sql('update purchases set ' + patch + " where id='" + purchase + "' returning id")
  await assert.rejects(step("status='paid'"), /Etapă/)
  await step("status='approved'")
  const quote = (
    await one(
      `insert into quotes(company_id,purchase_id,supplier_id,price) values('${org}','${purchase}','${supplier}',25) returning id`,
    )
  ).id
  await step("status='ordered',quote_id='" + quote + "'")
  await step("status='delivered',received=9")
  await assert.rejects(step('consumed=10'), /check constraint/)
  await step('consumed=5')
  await step(
    "status='invoiced',billed_qty=10,billed_price=25,billed_date=current_date,invoice='123'",
  )
  await assert.rejects(step("status='paid'"), /Justifică/)
  await step("status='paid',review='Confirmed'")
  assert.equal((await sql('select * from purchase_history')).length, 7)
  const doc = uuid()
  await sql(`insert into storage.objects values('site-documents','${org}/${doc}')`)
  await sql(
    `insert into documents(id,company_id,project_id,name,path) values('${doc}','${org}','${project}','File','${org}/${doc}')`,
  )
  const second = (
    await one(`insert into projects(company_id,name,location,lead,budget,deadline)
    values('${org}','B','B','C',10,current_date) returning id`)
  ).id
  const taskSQL = (site, material, file) => `insert into site_tasks
    (company_id,project_id,name,kind,assignee,deadline,priority,purchase_id,document_id)
    values('${org}','${site}','Fix tiles','defect','Ana',current_date,'urgent',${material},${file}) returning *`
  await assert.rejects(sql(taskSQL(second, "'" + purchase + "'", 'null')), /foreign key/)
  await assert.rejects(sql(taskSQL(second, 'null', "'" + doc + "'")), /foreign key/)
  const task = await one(taskSQL(project, "'" + purchase + "'", "'" + doc + "'"))
  assert.equal(task.status, 'open')
  const edit = (patch, version) =>
    sql(`update site_tasks set ${patch} where id='${task.id}' and version=${version} returning *`)
  await assert.rejects(edit("status='closed'", 0), /invalidă/)
  await assert.rejects(edit('start_day=current_date+1', 0), /check constraint/)
  await assert.rejects(edit("status='working',start_day=current_date", 0), /separat/)
  await assert.rejects(edit('version=12', 0), /permission denied/)
  await assert.rejects(edit("project_id='" + second + "'", 0), /permission denied/)
  await assert.rejects(edit("status='working',name='changed'", 0), /separat/)
  assert.equal((await edit("assignee='Team 2'", 0))[0].version, 1)
  assert.deepEqual(await edit("assignee='stale'", 0), [])
  await edit("status='working'", 1)
  await assert.rejects(edit("status='review',note='  '", 2), /notă/)
  await edit("status='review',note='Tiles fitted'", 2)
  await assert.rejects(edit("status='working'", 3), /notă/)
  await edit("status='working',note='Uneven'", 3)
  await edit("status='review',note='Corrected'", 4)
  await edit("status='closed'", 5)
  await assert.rejects(edit("area='Floor 1'", 6), /Redeschide/)
  await edit("status='working',note='Recheck'", 6)
  const events = await sql('select * from task_events order by version')
  assert.equal(events.length, 8)
  assert.equal(events[0].actor, owner)
  assert.equal(events[4].snapshot.note, 'Uneven')
  await assert.rejects(sql('delete from task_events'), /permission denied/)
  await assert.rejects(sql('insert into task_events default values'), /permission denied/)
  await sql(`select manage_member('${org}','viewer@test.com','viewer')`)
  await login(viewer)
  assert.equal((await sql('select * from task_events')).length, 8)
  assert.deepEqual(await edit("status='review',note='No'", 7), [])
  await assert.rejects(sql(taskSQL(project, 'null', 'null')), /row-level/)
  assert.equal((await sql('select * from storage.objects')).length, 1)
  assert.equal((await sql('update projects set progress=55 returning id')).length, 0)
  await assert.rejects(
    sql(`insert into people(company_id,name,job) values('${org}','x','y')`),
    /row-level/,
  )
  await assert.rejects(sql(`select manage_member('${org}','other@test.com','manager')`), /refuzat/)
  await login(outsider)
  const other = (await one("select create_company('Other') as id")).id
  for (const table of [
    'site_tasks',
    'task_events',
    'storage.objects',
    'projects',
    'changes',
    'purchase_history',
    'quotes',
    'documents',
    'purchases',
  ])
    assert.deepEqual(await sql('select * from ' + table), [])
  await assert.rejects(
    sql(
      `insert into reports(company_id,project_id,name,day,workers) values('${other}','${project}','Test',current_date,2)`,
    ),
    /foreign key/,
  )
  await assert.rejects(
    sql(`insert into storage.objects values('site-documents','${org}/x')`),
    /row-level/,
  )
  await login(owner)
  await sql(`select manage_member('${org}','viewer@test.com','manager')`)
  await login(viewer)
  assert.equal((await edit("status='review',note='Verified on site'", 7))[0].version, 8)
  assert.equal((await one('select actor from task_events where version=8')).actor, viewer)
  const share = (type, id, version, address = "'other@test.com'", files = "'{}'") =>
    sql(`select share_client('${type}','${id}',${version},${address},${files})`)
  await assert.rejects(share('project', project, 0), /refuzat/)
  await assert.rejects(sql(`update projects set client_id='${outsider}'`), /permission/)
  await assert.rejects(
    sql(`insert into projects(company_id,client_id) values('${org}','${outsider}')`),
    /permission/,
  )
  await login(owner)
  const draft = (items) =>
    one(`insert into estimates(company_id,code,customer,name,location,valid_until,vat,items)
    values('${org}','D1','Client','Office','Street',current_date+10,10,'${JSON.stringify(items)}') returning *`)
  const item = { name: 'Materials', unit: 'kg', quantity: 1.005, cost: 21, price: 31 }
  await assert.rejects(draft([]), /poziții/)
  await assert.rejects(draft([{ ...item, cost: null }]), /incompletă/)
  await assert.rejects(draft([{ ...item, quantity: -1 }]), /cantitățile/)
  const estimate = await draft([item, item])
  const action = (op, version, payload = {}) =>
    one(
      `select estimate_action('${estimate.id}',${version},'${op}','${JSON.stringify(payload)}') as id`,
    )
  await assert.rejects(sql("update estimates set status='issued'"), /permission/)
  await assert.rejects(share('estimate', estimate.id, 0), /refuzat/)
  await assert.rejects(action('convert', 0), /indisponibilă/)
  await action('issue', 0)
  assert.deepEqual(await sql("update estimates set name='Changed' returning id"), [])
  await assert.rejects(action('accept', 1), /referința/)
  await assert.rejects(action('client_accept', 1), /refuzat/)
  await assert.rejects(share('project', second, 0, undefined, `'{${doc}}'`), /aparține/)
  await assert.rejects(share('project', second, 0, "'viewer@test.com'"), /afara companiei/)
  await assert.rejects(share('project', second, 0, "'missing@test.com'"), /confirmat/)
  const internal = uuid()
  await sql(`insert into storage.objects values('site-documents','${org}/${internal}')`)
  await sql(
    `insert into documents(id,company_id,project_id,name,path) values('${internal}','${org}','${project}','Internal','${org}/${internal}')`,
  )
  await share('project', project, 0, undefined, `'{${doc}}'`)
  await share('estimate', estimate.id, 1)
  const feed = async () => (await one('select client_feed() as data')).data
  await login(outsider)
  assert.deepEqual(await sql('select * from estimates'), [])
  assert.deepEqual(await sql('select * from projects'), [])
  assert.deepEqual(await sql('select * from documents'), [])
  const clientView = await feed()
  assert.equal(clientView.sites[0].files[0].path, org + '/' + doc)
  assert.equal(clientView.sites[0].files.length, 1)
  assert.equal(clientView.offers[0].items[0].price, 31)
  assert.doesNotMatch(JSON.stringify(clientView), /cost|budget|client_email|lead|contract_value/)
  assert.equal((await sql('select * from storage.objects')).length, 1)
  await assert.rejects(action('accept', 2, { reference: 'test' }), /refuzat/)
  await assert.rejects(action('client_accept', null), /modificat/)
  await action('client_accept', 2)
  await assert.rejects(action('client_decline', 3), /indisponibilă/)
  await assert.rejects(action('convert', 3), /refuzat/)
  await login(owner)
  const details = { lead: 'Team', deadline: '2030-01-02' }
  const converted = await action('convert', 3, details)
  const job = await one(`select * from projects where id='${converted.id}'`)
  assert.equal(+job.contract_value, 62.32)
  assert.equal(+job.budget, 42.22)
  assert.equal(job.client_id, null)
  await assert.rejects(action('convert', 3, details), /modificat/)
  await assert.rejects(action('convert', 4, details), /indisponibilă/)
  await assert.rejects(sql(`update projects set contract_value=300 where id='${job.id}'`), /deviz/)
  await sql(`update projects set remaining_cost=100 where id='${job.id}'`)
  await share('estimate', estimate.id, 4, 'null')
  await share('project', project, 1, 'null')
  await sql(`update projects set contract_value=300,remaining_cost=0 where id='${project}'`)
  const revised =
    await one(`insert into estimates(company_id,code,customer,name,location,valid_until,vat,items)
    select company_id,'D2',customer,name,location,current_date-2,vat,items from estimates where id='${estimate.id}' returning id`)
  await assert.rejects(sql(`select estimate_action('${revised.id}',0,'issue')`), /valabilitatea/)
  await sql(`update estimates set valid_until=current_date+10 where id='${revised.id}'`)
  await sql(`select estimate_action('${revised.id}',1,'issue')`)
  await sql(`select estimate_action('${revised.id}',2,'decline','{"reference":"email"}')`)
  await assert.rejects(sql(`select estimate_action('${revised.id}',3,'convert')`), /indisponibilă/)
  await login(outsider)
  assert.deepEqual(await feed(), { offers: [], sites: [] })
  assert.deepEqual(await sql('select * from storage.objects'), [])
  await login(owner)
  await sql(`select manage_member('${org}','viewer@test.com','remove')`)
  await login(viewer)
  assert.deepEqual(await sql('select * from projects'), [])
  assert.deepEqual(await sql('select * from task_events'), [])
  assert.deepEqual(await sql('select * from site_tasks'), [])
})
