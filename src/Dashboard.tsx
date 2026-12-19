import { useState } from 'react'
import {
  Building2,
  ChevronRight,
  ClipboardCheck,
  Truck,
  FileWarning,
  Wrench,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCheck,
  ListChecks,
  FileText,
  ShoppingCart,
} from 'lucide-react'
import { Welcome } from './Guide'
import { editTask } from './SiteTasks'
import { offerDay } from './commercial'
import { byDeadline } from './planning'
import {
  date,
  fmt,
  ledger,
  mismatch,
  money,
  series,
  shortDate,
  totals,
  type Project,
} from './model'
import { More, Panel, Progress, Table, Tag, type Context } from './ui'

export function tasks(c: Context) {
  const { d, go } = c
  const todo = d.purchases.flatMap((p) => {
    const run = () => go('purchases', p.id)
    const sub = p.name + ' · ' + c.site(p.project_id)
    if (p.status === 'invoiced' && mismatch(p, d))
      return [{ title: 'Diferență la facturare', sub, icon: FileWarning, tone: 'red', run }]
    if (p.status === 'ordered' && p.needed < date())
      return [{ title: 'Livrare întârziată', sub, icon: Truck, tone: 'orange', run }]
    return []
  })
  const requests = d.purchases.filter((r) => r.status === 'requested')
  if (requests.length)
    todo.push({
      title:
        requests.length + ' ' + (requests.length === 1 ? 'cerere de aprobat' : 'cereri de aprobat'),
      sub: requests.map((r) => r.name).join(', '),
      icon: ClipboardCheck,
      tone: 'blue',
      run: () => go('purchases', 'requested'),
    })
  for (const u of d.equipment.filter((u) => u.service <= date(7)))
    todo.push({
      title: u.service < date() ? 'Revizie restantă' : 'Revizie în următoarele 7 zile',
      sub: u.name + ' · ' + shortDate(u.service),
      icon: Wrench,
      tone: 'purple',
      run: () => go('equipment'),
    })
  for (const item of d.changes.filter((r) => r.status === 'done'))
    todo.push({
      title: 'Lucrare de facturat',
      sub: item.name + ' · ' + money(item.amount),
      icon: FileWarning,
      tone: 'orange',
      run: () => go('projects', item.project_id + '/finance'),
    })
  for (const p of d.projects) {
    const b = c.budgets.get(p.id)!
    if (b.remaining < 0 && !b.missingPrice)
      todo.push({
        title: 'Buget depășit cu ' + money(-b.remaining / 100),
        sub: p.name + ' · inclusiv comenzi nefacturate',
        icon: Wallet,
        tone: 'red',
        run: () => go('projects', p.id + '/finance'),
      })
  }
  const work = d.site_tasks
    .filter(
      (t) =>
        t.status !== 'closed' &&
        (t.status === 'review' ||
          t.deadline <= date() ||
          t.priority === 'urgent' ||
          c.risks.get(t.id)),
    )
    .sort(byDeadline)
    .map((t) => ({
      title:
        t.status === 'review'
          ? 'De verificat'
          : c.risks.get(t.id) ||
            (t.deadline < date()
              ? 'Sarcină întârziată'
              : t.deadline === date()
                ? 'Termen astăzi'
                : 'Sarcină urgentă'),
      sub: [t.name, c.site(t.project_id), t.assignee].join(' · '),
      icon: ListChecks,
      tone: t.status === 'review' ? 'purple' : t.deadline < date() ? 'red' : 'orange',
      run: () => go('tasks', t.id),
    }))
  for (const e of d.estimates) {
    if (e.status === 'accepted' && !e.project_id)
      todo.push({
        title: 'Ofertă acceptată · șantier de creat',
        sub: e.code + ' · ' + e.customer,
        icon: FileText,
        tone: 'green',
        run: () => go('estimates', e.id),
      })
  }
  return [...work, ...todo]
}
export function Tasks({ c, all = false }: { c: Context; all?: boolean }) {
  const items = tasks(c)
  return (
    <div className="tasks">
      {!items.length ? (
        <div className="empty">
          <CheckCheck />
          Ești la zi.
        </div>
      ) : (
        items.slice(0, all ? undefined : 4).map(({ title, sub, tone, icon: Icon, run }, i) => (
          <button
            key={i}
            onClick={() => {
              c.open(null)
              run()
            }}
          >
            <span className={'tile ' + tone}>
              <Icon />
            </span>
            <div>
              <b>{title}</b>
              <small>{sub}</small>
            </div>
            <ChevronRight size={16} />
          </button>
        ))
      )}
    </div>
  )
}
function Chart({ rows }: { rows: ReturnType<typeof ledger> }) {
  const [months, set] = useState(6)
  const [hover, setHover] = useState<number>()
  const data = series(rows, months)
  const max = Math.max(1, ...data.flatMap((r) => [r.income, r.expense]))
  const scale = Math.pow(10, Math.floor(Math.log10(max / 4)))
  const top = Math.ceil((max / 4 / scale) * 4) * scale
  const x = (i: number) => (100 * i) / (months - 1)
  const y = (n: number) => 100 - (n / top) * 100
  const line = (key: 'income' | 'expense') =>
    data.map((v, i) => [x(i) * 6, y(v[key]) * 2].join(',')).join(' ')
  return (
    <Panel
      title="Evoluție financiară"
      action={
        <select
          className="period"
          aria-label="Perioada graficului"
          value={months}
          onChange={(e) => {
            set(+e.target.value)
            setHover(undefined)
          }}
        >
          {[3, 6, 12].map((m) => (
            <option key={m} value={m}>
              Ultimele {m} luni
            </option>
          ))}
        </select>
      }
    >
      <div className="legend">
        <span>Încasări</span>
        <span>Cheltuieli</span>
        <small>RON</small>
      </div>
      <div className="plot" onPointerLeave={() => setHover(undefined)}>
        {[0, 1, 2, 3, 4].map((i) => {
          const val = (top * (4 - i)) / 4
          return (
            <div className="gridline" style={{ top: i * 25 + '%' }} key={i}>
              <span>
                {Intl.NumberFormat('ro-RO', {
                  notation: 'compact',
                  maximumFractionDigits: 1,
                }).format(val)}
              </span>
            </div>
          )
        })}
        <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
          {(['income', 'expense'] as const).map((k, i) => (
            <g key={k} style={{ color: i ? 'var(--blue)' : 'var(--accent)' }}>
              <defs>
                <linearGradient id={k} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="currentColor" stopOpacity=".17" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon points={'0,200 ' + line(k) + ' 600,200'} fill={'url(#' + k + ')'} />
              <polyline
                stroke="currentColor"
                strokeLinejoin="round"
                fill="none"
                strokeWidth="2.7"
                vectorEffect="non-scaling-stroke"
                points={line(k)}
              />
            </g>
          ))}
        </svg>
        {data.map((r, i) => (
          <button
            className="point"
            key={i}
            style={{ left: x(i) + '%', width: 100 / (months - 1) + '%' }}
            onPointerEnter={() => setHover(i)}
            onClick={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(undefined)}
            aria-label={
              r.month + ' încasări ' + money(r.income) + ', cheltuieli ' + money(r.expense)
            }
          >
            <i style={{ top: y(r.income) + '%' }} />
            <i style={{ top: y(r.expense) + '%' }} />
            <span>{months === 12 ? r.month.slice(0, 1) : r.month.replace('.', '')}</span>
          </button>
        ))}
        {hover !== undefined && (
          <div className="tooltip" style={{ left: Math.min(78, Math.max(22, x(hover))) + '%' }}>
            <b>{data[hover].month}</b>
            <br />
            Încasări {money(data[hover].income)}
            <br />
            Cheltuieli {money(data[hover].expense)}
          </div>
        )}
      </div>
    </Panel>
  )
}
export function Summary({ c }: { c: Context }) {
  const { d, go } = c,
    rows = ledger(d)
  const { income, expense } = totals(rows)
  const active = d.projects.filter((p) => p.progress < 100)
  const budget = d.projects.reduce((s, p) => s + p.budget, 0)
  const cards = [
    {
      label: 'Șantiere active',
      value: active.length,
      icon: Building2,
      tone: 'blue',
      note:
        d.projects.length === 0
          ? 'Niciun șantier adăugat'
          : d.projects.length === 1
            ? 'Un șantier în total'
            : 'Din ' + d.projects.length + ' șantiere în total',
      run: () => go('projects'),
    },
    {
      label: 'Încasări totale',
      value: fmt(income),
      icon: ArrowDownLeft,
      tone: 'green',
      note: 'Toate încasările înregistrate',
      run: () => go('finance'),
    },
    {
      label: 'Cheltuieli totale',
      value: fmt(expense),
      icon: ArrowUpRight,
      tone: 'orange',
      note: budget
        ? fmt(Math.round((expense / budget) * 100)) + '% din bugetul total'
        : 'Inclusiv facturi de achiziții',
      run: () => go('finance'),
    },
    {
      label: 'Sold operațional',
      value: fmt(Math.round((income - expense) * 100) / 100),
      icon: Wallet,
      tone: 'purple',
      note: 'Încasări minus cheltuieli',
      run: () => go('finance'),
    },
  ]
  return (
    <div className="stats">
      {cards.map(({ label, value, icon: Icon, tone, note, run }, i) => (
        <button key={label} className="card stat" onClick={run}>
          <div>
            <span className={'tile ' + tone}>
              <Icon />
            </span>
            {label}
          </div>
          <strong>
            {value}
            {i !== 0 && <em>lei</em>}
          </strong>
          <small>{note}</small>
        </button>
      ))}
    </div>
  )
}
function Building({ p }: { p: Project }) {
  const theme = p.name.length % 3
  const color = ['#6089ae', '#c08653', '#749284'][theme]
  return (
    <svg className="building" viewBox="0 0 50 42" aria-hidden="true">
      <rect width="50" height="42" fill={['#c4def2', '#f7ddbc', '#cee1ea'][theme]} />
      <path fill={color} d="M0 42V20L19 13V42Z" />
      <path fill="#f3f0e5" d="M19 13L38 19V42H19Z" />
      <path fill="#233d52" d="M13 42V10L31 3V42Z" />
      <path fill={color} d="M31 3L47 10V42H31Z" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          transform={'translate(0 ' + i * 7 + ')'}
          stroke="#faf9ef"
          strokeWidth="2.4"
          fill="none"
          d="M11 11L31 4L49 11"
        />
      ))}
      <path d="M16 11V42M23 8V42M36 8V42M44 11V42" stroke="#fff9" strokeWidth="1.4" />
    </svg>
  )
}
export function Sites({ c, compact = false }: { c: Context; compact?: boolean }) {
  const { d, go, write, create } = c
  const list = compact ? d.projects.filter((p) => p.progress < 100).slice(0, 5) : d.projects
  return (
    <Panel
      title={compact ? 'Șantiere active' : 'Toate șantierele'}
      action={
        compact ? (
          <More label="Vezi toate" run={() => go('projects')} />
        ) : (
          write && (
            <button className="primary" onClick={() => create('projects')}>
              + Șantier nou
            </button>
          )
        )
      }
    >
      <Table
        cols={['Șantier', 'Responsabil', 'Progres', 'Buget', 'Termen', 'Stare', '']}
        rows={list.map((p) => {
          const overdue = p.deadline < date() && p.progress < 100
          const over = c.budgets.get(p.id)!.remaining < 0
          return [
            <button className="plain name" onClick={() => go('projects', p.id)}>
              <Building p={p} />
              <div>
                {p.name}
                <small>{p.location}</small>
              </div>
            </button>,
            p.lead,
            <Progress p={p} />,
            money(p.budget),
            shortDate(p.deadline),
            <Tag tone={over || overdue ? 'red' : p.progress === 100 ? 'blue' : 'green'}>
              {over
                ? 'Buget depășit'
                : overdue
                  ? 'Întârziat'
                  : p.progress === 100
                    ? 'Finalizat'
                    : 'În lucru'}
            </Tag>,
            <button
              className="icon"
              aria-label={'Deschide ' + p.name}
              onClick={() => go('projects', p.id)}
            >
              <ChevronRight size={16} />
            </button>,
          ]
        })}
        empty={
          compact
            ? 'Toate șantierele sunt finalizate.'
            : 'Nu există șantiere. Poți porni de la un deviz acceptat sau poți adăuga un șantier direct.'
        }
      />
    </Panel>
  )
}
function Activity({ c }: { c: Context }) {
  const { d, go } = c
  const first = d.projects[0]
  if (
    c.write &&
    d.projects.length === 1 &&
    first.progress === 0 &&
    !d.site_tasks.length &&
    !d.purchases.length &&
    !d.reports.length
  ) {
    return (
      <Panel title="Următorii pași">
        <div className="first-activity">
          <p>
            Șantierul <b>{first.name}</b> este pregătit. Alege ce vrei să organizezi mai întâi.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => editTask(c, first.id)}>
              <ListChecks />
              Adaugă o sarcină
            </button>
            <button className="secondary" onClick={() => c.create('purchases', first.id)}>
              <ShoppingCart />
              Cere materiale
            </button>
          </div>
          <button className="link" onClick={() => go('projects', first.id)}>
            Vezi șantierul <ChevronRight />
          </button>
        </div>
      </Panel>
    )
  }
  const today = offerDay()
  const items = [
    {
      label: 'Oferte în așteptare',
      count: d.estimates.filter((e) => e.status === 'issued' && e.valid_until >= today).length,
      icon: FileText,
      run: () => go('estimates'),
    },
    {
      label: 'Sarcini deschise',
      count: d.site_tasks.filter((t) => t.status !== 'closed').length,
      icon: ListChecks,
      run: () => go('tasks'),
    },
    {
      label: 'Achiziții în curs',
      count: d.purchases.filter((p) => !['paid', 'rejected'].includes(p.status)).length,
      icon: ShoppingCart,
      run: () => go('purchases'),
    },
  ]
  return (
    <Panel title="Activitate în curs">
      <div className="activity-list">
        {items.map(({ label, count, icon: Icon, run }) => (
          <button key={label} onClick={run}>
            <Icon />
            {label}
            <b>{count}</b>
            <ChevronRight />
          </button>
        ))}
      </div>
    </Panel>
  )
}
export function Dashboard(c: Context) {
  if (!c.d.projects.length) return <Welcome c={c} />
  const n = tasks(c).length
  const rows = ledger(c.d)
  return (
    <>
      <Summary c={c} />
      <div className="overview">
        {rows.length ? <Chart rows={rows} /> : <Activity c={c} />}
        <Panel
          title="Necesită atenție"
          action={
            <button
              className="counter"
              aria-label={'Vezi toate notificările · ' + n}
              onClick={() => c.open({ title: 'Notificări', body: <Tasks c={c} all /> })}
            >
              {n}
            </button>
          }
        >
          <Tasks c={c} />
        </Panel>
      </div>
      <Sites c={c} compact />
    </>
  )
}
