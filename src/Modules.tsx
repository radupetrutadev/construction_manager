import { Changes } from './Changes'
import { useState } from 'react'
import { BudgetOverview, ProjectBudget } from './Budget'
import { ProjectTasks } from './SiteTasks'
import { Forecast, ProfitOverview } from './Forecast'
import { Sharing } from './Sharing'
import { taskKind, taskStatus } from './planning'
import { Download, Search, ListChecks, Wallet, FolderClosed, ArrowUpRight } from 'lucide-react'
import { descriptions } from './Guide'
import { date, fmt, ledger, money, shortDate, statuses, totals } from './model'
import {
  Add,
  pages,
  Export,
  Panel,
  Progress,
  Table,
  Tag,
  info,
  day,
  num,
  options,
  select,
  text,
  type Context,
  type Open,
  type Page,
  type Save,
} from './ui'
import { download, friendly, upload } from './store'
import { Sites, Summary } from './Dashboard'
import type { Data } from './model'

export function creator(d: Data, org: string, open: Open, save: Save) {
  return function create(key: string, id?: string) {
    const project = select('project_id', 'Șantier', options(d.projects), id)
    const name = text('name', 'Denumire')
    if (!d.projects.length && !['projects', 'people', 'suppliers'].includes(key)) {
      open({
        title: 'Șantier necesar',
        body: (
          <>
            <p>
              Această înregistrare trebuie asociată unui șantier. Creează unul, apoi revino aici.
            </p>
            <button className="primary" onClick={() => create('projects')}>
              Adaugă primul șantier
            </button>
          </>
        ),
      })
      return
    }
    switch (key) {
      case 'projects':
        return open({
          title: 'Șantier nou',
          fields: [
            name,
            text('location', 'Localitate / adresă'),
            text('lead', 'Responsabil'),
            num('budget', 'Buget (lei)'),
            day('deadline', 'Termen', date(90)),
          ],
          action: (v) =>
            save('projects', {
              name: v.name,
              location: v.location,
              lead: v.lead,
              deadline: v.deadline,
              budget: +v.budget,
              progress: 0,
            }),
        })
      case 'purchases':
        return open({
          title: 'Cerere nouă',
          fields: [
            project,
            text('name', 'Material'),
            num('quantity', 'Cantitate', undefined, 0.001, 0.001),
            text('unit', 'Unitate de măsură'),
            day('needed', 'Necesar la', date(1)),
          ],
          action: (v) =>
            save('purchases', {
              project_id: v.project_id,
              name: v.name,
              quantity: +v.quantity,
              unit: v.unit,
              needed: v.needed,
              status: 'requested',
            }),
        })
      case 'suppliers':
        return open({
          title: 'Furnizor nou',
          fields: [name, { ...text('contact', 'Contact (opțional)'), optional: true }],
          action: (v) => save('suppliers', { name: v.name, contact: v.contact }),
        })
      case 'reports':
        return open({
          title: 'Raport zilnic',
          fields: [
            project,
            day('day', 'Data'),
            num('workers', 'Muncitori prezenți', undefined, 0, 1),
            { ...text('name', 'Lucrări, probleme și necesar'), type: 'textarea' },
          ],
          action: (v) =>
            save('reports', {
              project_id: v.project_id,
              name: v.name,
              day: v.day,
              workers: +v.workers,
            }),
        })
      case 'entries':
        return open({
          title: 'Înregistrare financiară',
          body: (
            <p>
              Facturile din Aprovizionare sunt incluse automat în cheltuieli. Nu le introduce din
              nou.
            </p>
          ),
          fields: [
            project,
            select('kind', 'Tip', [
              ['income', 'Încasare'],
              ['expense', 'Cheltuială'],
            ]),
            text('name', 'Descriere'),
            num('amount', 'Sumă (lei)'),
            day('day', 'Data'),
          ],
          action: (v) =>
            save('entries', {
              project_id: v.project_id,
              kind: v.kind === 'income' ? 'income' : 'expense',
              name: v.name,
              day: v.day,
              amount: +v.amount,
            }),
        })
      case 'people':
        return open({
          title: 'Angajat nou',
          fields: [text('name', 'Nume și prenume'), text('job', 'Funcție')],
          action: (v) => save('people', { name: v.name, job: v.job }),
        })
      case 'shifts':
        return open({
          title: 'Adaugă pontaj',
          fields: [
            select('person_id', 'Angajat', options(d.people)),
            project,
            day('day', 'Data'),
            num('hours', 'Ore', 8, 0.25, 0.25, 24),
          ],
          action: (v) => {
            const same = d.shifts.filter((r) => r.person_id === v.person_id && r.day === v.day)
            if (
              same.some((r) => r.project_id === v.project_id) ||
              same.reduce((s, r) => s + r.hours, 0) + +v.hours > 24
            )
              throw Error('Pontaj duplicat sau prea multe ore în această zi.')
            return save('shifts', {
              project_id: v.project_id,
              person_id: v.person_id,
              day: v.day,
              hours: +v.hours,
            })
          },
        })
      case 'equipment':
        return open({
          title: 'Utilaj nou',
          fields: [
            name,
            text('code', 'Cod inventar'),
            project,
            day('service', 'Următoarea revizie', date(30)),
          ],
          action: (v) =>
            save('equipment', {
              project_id: v.project_id,
              name: v.name,
              code: v.code,
              service: v.service,
            }),
        })
      case 'documents':
        return open({
          title: 'Adaugă document',
          fields: [
            project,
            {
              key: 'file',
              type: 'file',
              label: 'PDF, PNG sau JPEG · max. 5 MB',
            },
          ],
          action: async (v, file) =>
            save('documents', { project_id: v.project_id, ...(await upload(org, file)) }),
        })
    }
  }
}
export function Projects(c: Context) {
  const { d, go, write, save, open, create } = c
  const p = d.projects.find((p) => p.id === c.arg)
  if (!p) return <Sites c={c} />
  const { income } = totals(ledger(d).filter((r) => r.project_id === p.id))
  const section = c.section === 'finance' || c.section === 'files' ? c.section : 'activity'
  const sections = [
    {
      key: 'activity',
      label: 'Activitate',
      detail: 'Sarcini, materiale și rapoarte',
      icon: ListChecks,
    },
    {
      key: 'finance',
      label: 'Buget și profit',
      detail: 'Costuri și lucrări suplimentare',
      icon: Wallet,
    },
    {
      key: 'files',
      label: c.admin ? 'Documente și client' : 'Documente',
      detail: c.admin ? 'Fișiere și acces în portal' : 'Fotografii și fișiere',
      icon: FolderClosed,
    },
  ]
  return (
    <>
      <div className="site-summary">
        <Panel
          title="Detalii șantier"
          action={
            write && (
              <button
                className="secondary"
                onClick={() =>
                  open({
                    title: 'Actualizează progresul',
                    fields: [num('progress', 'Progres (%)', p.progress, 0, 1, 100)],
                    action: (v) => save('projects', { progress: +v.progress }, p.id),
                  })
                }
              >
                Actualizează progresul
              </button>
            )
          }
        >
          {info([
            ['Locație', p.location],
            ['Responsabil', p.lead],
            ['Termen', shortDate(p.deadline)],
            ['Progres', <Progress p={p} />],
            ['Încasări', money(income)],
          ])}
        </Panel>
      </div>
      <div className="site-sections" role="group" aria-label="Secțiuni șantier">
        {sections.map(({ key, label, detail, icon: Icon }) => (
          <button
            key={key}
            aria-label={label}
            aria-pressed={section === key}
            onClick={() => go('projects', p.id + (key === 'activity' ? '' : '/' + key))}
          >
            <Icon />
            <span>
              {label}
              <small>{detail}</small>
            </span>
          </button>
        ))}
      </div>
      {section === 'finance' && (
        <>
          <ProjectBudget c={c} site={p.id} />
          <Forecast c={c} project={p} />
          <Changes c={c} id={p.id} />
        </>
      )}
      {section === 'files' && (
        <>
          <Documents c={c} id={p.id} />
          {c.admin && <Sharing c={c} row={p} />}
        </>
      )}
      {section === 'activity' && (
        <>
          <ProjectTasks c={c} site={p.id} />
          <Panel
            title="Aprovizionare"
            action={write && <Add label="Cerere nouă" run={() => create('purchases', p.id)} />}
          >
            <Table
              cols={['Material', 'Cantitate', 'Etapă']}
              empty="Aici vor apărea cererile de materiale și comenzile acestui șantier."
              rows={d.purchases
                .filter((r) => r.project_id === p.id)
                .map((r) => [
                  <button className="link" onClick={() => go('purchases', r.id)}>
                    {r.name}
                  </button>,
                  fmt(r.quantity) + ' ' + r.unit,
                  statuses[r.status],
                ])}
            />
          </Panel>
          <Reports c={c} id={p.id} />
        </>
      )}
    </>
  )
}
export function Reports({ c, id }: { c: Context; id?: string }) {
  const rows = c.d.reports
    .filter((r) => !id || id === r.project_id)
    .map((r) => [shortDate(r.day), c.site(r.project_id), r.workers, r.name])
  const cols = ['Data', 'Șantier', 'Muncitori', 'Activitate']
  return (
    <Panel
      title="Rapoarte zilnice"
      action={
        <div className="actions">
          <Export name="rapoarte" rows={[cols, ...rows]} />
          {c.write && <Add label="Raport nou" run={() => c.create('reports', id)} />}
        </div>
      }
    >
      <Table
        cols={cols}
        rows={rows}
        empty="Primul raport va arăta când s-a lucrat, ce s-a făcut și câți oameni au participat."
      />
    </Panel>
  )
}
export function Finance(c: Context) {
  const [id, set] = useState('')
  const rows = ledger(c.d).filter((r) => !id || r.project_id === id)
  const { income, expense } = totals(rows)
  const cols = ['Data', 'Șantier', 'Descriere', 'Tip', 'Sumă (lei)']
  const values = rows.map((r) => [
    r.day,
    c.site(r.project_id),
    r.name,
    r.kind === 'income' ? 'Încasare' : 'Cheltuială',
    r.amount,
  ])
  return (
    <>
      {!id && <Summary c={c} />}
      <div className="actions">
        <select value={id} onChange={(e) => set(e.target.value)} aria-label="Filtru șantier">
          <option value="">Toate șantierele</option>
          {c.d.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <BudgetOverview c={c} site={id} />
      <ProfitOverview c={c} site={id} />
      <Panel
        title="Registru financiar"
        action={
          <div className="actions">
            <Export name="financiar" rows={[cols, ...values]} />
            {c.write && <Add label="Înregistrare" run={() => c.create('entries', id)} />}
          </div>
        }
      >
        <div className="filters">
          <span>
            Încasări <b>{money(income)}</b>
          </span>
          <span>
            Cheltuieli <b>{money(expense)}</b>
          </span>
        </div>
        <Table
          cols={cols}
          empty="Adaugă o încasare sau o cheltuială. Facturile din Aprovizionare apar automat aici."
          rows={rows.map((r, i) => [
            shortDate(r.day),
            c.site(r.project_id),
            r.name,
            <Tag tone={r.kind === 'income' ? 'green' : 'orange'}>{values[i][3]}</Tag>,
            money(r.amount),
          ])}
        />
      </Panel>
    </>
  )
}
export function People({ d, create, site, write }: Context) {
  const cols = ['Angajat', 'Șantier', 'Data', 'Ore']
  const rows = d.shifts.map((r) => [
    d.people.find((p) => p.id === r.person_id)?.name || '',
    site(r.project_id),
    r.day,
    r.hours,
  ])
  return (
    <>
      <Panel
        title="Angajați"
        action={write && <Add label="Angajat nou" run={() => create('people')} />}
      >
        <Table
          cols={['Nume', 'Funcție', 'Ore totale']}
          empty="Adaugă un angajat pentru a-i putea înregistra orele lucrate."
          rows={d.people.map((p) => [
            p.name,
            p.job,
            fmt(d.shifts.filter((r) => r.person_id === p.id).reduce((s, r) => s + r.hours, 0)),
          ])}
        />
      </Panel>
      <Panel
        title="Pontaj"
        action={
          <div className="actions">
            <Export name="pontaj" rows={[cols, ...rows]} />
            {write && d.people.length > 0 && <Add label="Pontaj" run={() => create('shifts')} />}
          </div>
        }
      >
        <Table
          cols={cols}
          rows={rows}
          empty="Pontajul leagă un angajat de un șantier și de o zi de lucru."
        />
      </Panel>
    </>
  )
}
export function Equipment({ d, create, site, write, open, save }: Context) {
  return (
    <Panel
      title="Registru utilaje"
      action={write && <Add label="Utilaj nou" run={() => create('equipment')} />}
    >
      <Table
        cols={['Cod', 'Utilaj', 'Șantier', 'Revizie', '']}
        empty="Înregistrează primul utilaj cu data următoarei revizii pentru a primi alerte."
        rows={d.equipment.map((r) => [
          r.code,
          r.name,
          site(r.project_id),
          <Tag tone={r.service <= date(7) ? 'orange' : 'green'}>{shortDate(r.service)}</Tag>,
          write && (
            <button
              className="link"
              onClick={() =>
                open({
                  title: r.name,
                  fields: [
                    select('project_id', 'Șantier', options(d.projects), r.project_id),
                    day('service', 'Următoarea revizie', r.service),
                  ],
                  action: (v) =>
                    save('equipment', { project_id: v.project_id, service: v.service }, r.id),
                })
              }
            >
              Actualizează
            </button>
          ),
        ])}
      />
    </Panel>
  )
}
export function Documents({ c, id }: { c: Context; id?: string }) {
  return (
    <Panel
      title="Documente și fotografii"
      action={c.write && <Add label="Document nou" run={() => c.create('documents', id)} />}
    >
      <Table
        cols={['Fișier', 'Șantier', 'Încărcat', '']}
        empty="Aici poți păstra planuri PDF și fotografii JPG sau PNG de cel mult 5 MB fiecare."
        rows={c.d.documents
          .filter((r) => !id || id === r.project_id)
          .map((r) => [
            r.name,
            c.site(r.project_id),
            shortDate(r.created_at),
            <button
              className="link"
              onClick={() =>
                download(r).catch((e) =>
                  c.open({ title: 'Descărcare eșuată', body: <p>{friendly(e)}</p> }),
                )
              }
            >
              <Download />
              Descarcă
            </button>,
          ])}
      />
    </Panel>
  )
}
const keywords: Partial<Record<Page, string>> = {
  purchases: 'furnizori facturi e-factura XML comandă recepție plăți',
  inventory: 'stocuri consum depozit',
  projects: 'contract portal client lucrări suplimentare aprobare',
  people: 'pontaj personal',
  estimates: 'ofertă prețuri TVA',
  schedule: 'gantt calendar echipă',
  settings: 'membri roluri colegi permisiuni deconectare',
  documents: 'fotografii poze imagini PDF',
  finance: 'registru marjă profit prognoză buget',
}
export function Finder({ c }: { c: Context }) {
  const [q, set] = useState('')
  const { d, site } = c
  const items: [string, string, Page, string?][] = []
  for (const e of d.estimates)
    items.push([e.code + ' · ' + e.name, 'Deviz · ' + e.customer, 'estimates', e.id])
  for (const p of d.projects)
    items.push([p.name, 'Șantier · ' + p.location + ' · ' + p.lead, 'projects', p.id])
  for (const t of d.site_tasks)
    items.push([
      t.name,
      [taskKind[t.kind], site(t.project_id), t.area, t.assignee, taskStatus[t.status]]
        .filter(Boolean)
        .join(' · '),
      'tasks',
      t.id,
    ])
  for (const p of d.purchases)
    items.push([
      p.name,
      site(p.project_id) + ' · ' + statuses[p.status] + ' ' + (p.invoice || ''),
      'purchases',
      p.id,
    ])
  for (const r of d.people) items.push([r.name, r.job, 'people'])
  for (const r of d.suppliers) items.push([r.name, 'Furnizor · ' + r.contact, 'purchases'])
  for (const r of d.equipment)
    items.push([r.name, r.code + ' · ' + site(r.project_id), 'equipment'])
  for (const r of d.documents) items.push([r.name, site(r.project_id), 'documents'])
  const clean = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  const matches = items.filter(([a, b]) => clean(a + ' ' + b).includes(clean(q.trim())))
  const sections = (Object.keys(pages) as Page[]).filter((page) =>
    clean([pages[page], descriptions[page], keywords[page] || ''].join(' ')).includes(
      clean(q.trim()),
    ),
  )
  const show = (page: Page, id?: string) => {
    c.open(null)
    c.go(page, id)
  }
  const results = matches.slice(0, 30)
  const destinations = sections.slice(0, q.trim() ? 6 : 4)
  return (
    <div className="finder">
      <label>
        <Search />
        <input
          autoFocus
          aria-label="Caută"
          value={q}
          placeholder="Caută în companie…"
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              if (results[0]) show(results[0][2], results[0][3])
              else if (destinations[0]) show(destinations[0])
            }
          }}
        />
      </label>
      {results.length > 0 && <small>Înregistrări</small>}
      {results.map(([a, b, page, id], i) => (
        <button
          key={i}
          onClick={() => {
            c.open(null)
            c.go(page, id)
          }}
        >
          {a}
          <small>{b}</small>
        </button>
      ))}
      {destinations.length > 0 && <small>Secțiuni</small>}
      {destinations.map((page) => (
        <button key={page} className="section-result" onClick={() => show(page)}>
          {pages[page]} <ArrowUpRight />
          <small>{descriptions[page]}</small>
        </button>
      ))}
      {!matches.length && !sections.length && (
        <p>Niciun rezultat. Încearcă un nume de șantier sau o activitate, cum ar fi „pontaj”.</p>
      )}
    </div>
  )
}
export function Assistant(c: Context) {
  const [question, set] = useState('budget')
  const answers: Record<string, string[][]> = {
    budget: c.d.projects.map((p) => {
      const b = c.budgets.get(p.id)!
      return [p.name, b.missingPrice ? 'Preț lipsă' : money(b.remaining / 100)]
    }),
    delays: c.d.site_tasks
      .filter((t) => c.risks.get(t.id))
      .map((t) => [t.name + ' · ' + c.site(t.project_id) + ' · ' + t.assignee, c.risks.get(t.id)!]),
    bills: c.d.purchases
      .filter((p) => p.status === 'invoiced')
      .map((p) => [
        p.invoice + ' · ' + c.site(p.project_id),
        money(p.billed_price! * p.billed_qty!),
      ]),
    supplies: c.d.purchases
      .filter((p) => p.received! > p.consumed)
      .map((p) => [
        p.name + ' · ' + c.site(p.project_id),
        fmt(p.received! - p.consumed) + ' ' + p.unit,
      ]),
  }
  return (
    <Panel title="Asistent operațional">
      <div className="pad">
        <p>Răspunsuri calculate direct din înregistrările companiei.</p>
        <select aria-label="Întrebare" value={question} onChange={(e) => set(e.target.value)}>
          <option value="budget">Ce buget rămâne după comenzi?</option>
          <option value="delays">Ce sarcini au materiale în risc?</option>
          <option value="bills">Ce facturi de achiziții sunt neachitate?</option>
          <option value="supplies">Unde avem materiale disponibile?</option>
        </select>
      </div>
      <Table cols={['Referință', 'Valoare']} rows={answers[question]} />
    </Panel>
  )
}
