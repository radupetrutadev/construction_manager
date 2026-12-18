import { useEffect, useMemo, useState } from 'react'
import {
  LayoutDashboard,
  FileText,
  ChartGantt,
  ListChecks,
  Building2,
  ShoppingCart,
  Package,
  Wallet,
  Users,
  Truck,
  FolderClosed,
  ClipboardList,
  Sparkles,
  Settings,
  Bell,
  Search,
  Menu,
  ChevronsUpDown,
  CalendarDays,
  Plus,
  ChevronDown,
  LogOut,
  HardHat,
  ChevronRight,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react'
import { type Data, type Member, initial } from './model'
import { client, save, read } from './store'
import { Estimates } from './Estimates'
import { Schedule } from './Schedule'
import {
  Modal,
  Logo,
  pages,
  Table,
  Panel,
  text,
  select,
  Add,
  type Context,
  type Page,
  type Popup,
  type Save,
} from './ui'
import { Dashboard, Tasks, tasks } from './Dashboard'
import {
  creator,
  Projects,
  Reports,
  People,
  Equipment,
  Finance,
  Documents,
  Finder,
  Assistant,
} from './Modules'
import { Procurement, Stock } from './Procurement'
import { TaskBoard, editTask } from './SiteTasks'
import { materialRisk, projectBudgets } from './planning'
import type { Tenant } from './main'
const logout = () => client().auth.signOut()

const groups: [string, [Page, LucideIcon][]][] = [
  [
    'General',
    [
      ['dashboard', LayoutDashboard],
      ['projects', Building2],
      ['estimates', FileText],
      ['tasks', ListChecks],
      ['schedule', ChartGantt],
      ['purchases', ShoppingCart],
      ['inventory', Package],
      ['finance', Wallet],
    ],
  ],
  [
    'Resurse',
    [
      ['people', Users],
      ['equipment', Truck],
      ['documents', FolderClosed],
      ['reports', ClipboardList],
    ],
  ],
  [
    'Instrumente',
    [
      ['assistant', Sparkles],
      ['settings', Settings],
    ],
  ],
]
const roles = { admin: 'Administrator', manager: 'Manager', viewer: 'Cititor' }
const go = (page: Page, arg = '') => {
  location.hash = page + (arg ? '/' + arg : '')
}
export default function Workspace({
  org,
  orgs,
  change,
  data: d,
  set,
  me,
  team,
}: Tenant & { data: Data; set: (d: Data) => void; me: Member; team: Member[] }) {
  const [hash, route] = useState(location.hash),
    [mobile, toggle] = useState(false)
  const [popup, open] = useState<Popup | null>(null)
  const [raw, arg = ''] = hash.slice(1).split('/')
  const page = Object.hasOwn(pages, raw) ? (raw as Page) : 'dashboard'
  const write = me.role !== 'viewer'
  const saveRow: Save = async (table, values, id) => {
    set(await save(d, org.id, table, values, id))
  }
  const create = creator(d, org.id, open, saveRow)
  const budgets = useMemo(() => projectBudgets(d), [d])
  const orders = new Map(d.purchases.map((p) => [p.id, p]))
  const risks = new Map(
    d.site_tasks.map((t) => [t.id, materialRisk(t, orders.get(t.purchase_id || ''))]),
  )
  const c: Context = {
    d,
    budgets,
    risks,
    write,
    arg,
    open,
    go,
    create,
    site: (id) => d.projects.find((p) => p.id === id)?.name || '—',
    save: saveRow,
    org: org.id,
    admin: me.role === 'admin',
    companyName: org.name,
    refresh: async () => set(await read(org.id)),
  }
  const alerts = tasks(c).length
  const search = () => open({ title: 'Caută în companie', body: <Finder c={c} /> })
  useEffect(() => {
    function navigate() {
      route(location.hash)
      open(null)
      toggle(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!popup) search()
      }
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const quick = () =>
    open({
      title: 'Adaugă',
      body: (
        <div className="quick">
          {(
            [
              ['projects', 'Șantier nou', Building2],
              ['site_tasks', 'Sarcină nouă', ListChecks],
              ['purchases', 'Cerere de materiale', ShoppingCart],
              ['entries', 'Înregistrare financiară', Wallet],
              ['reports', 'Raport zilnic', ClipboardList],
              ['documents', 'Document nou', FolderClosed],
              ['people', 'Angajat nou', Users],
              ['equipment', 'Utilaj nou', Truck],
            ] as [string, string, LucideIcon][]
          ).map(([k, label, Icon]) => (
            <button key={k} onClick={() => (k === 'site_tasks' ? editTask(c) : create(k))}>
              <Icon />
              {label}
              <ChevronRight />
            </button>
          ))}
        </div>
      ),
    })
  const username = me.email.split('@')[0].replace(/[._-]/g, ' ')
  const manage = (m?: Member) =>
    open({
      title: m ? 'Modifică accesul' : 'Adaugă membru',
      body: <p>{m ? m.email : 'Folosește adresa unui cont deja creat și confirmat.'}</p>,
      fields: [
        ...(m ? [] : [{ ...text('address', 'E-mail'), type: 'email' }]),
        select(
          'new_role',
          'Rol',
          [
            ['manager', 'Manager · citire și scriere'],
            ['viewer', 'Cititor · doar citire'],
            ...(m ? [['remove', 'Revocă accesul'] as [string, string]] : []),
          ],
          m?.role || 'viewer',
        ),
      ],
      action: async (v) => {
        const { error } = await client().rpc('manage_member', {
          org: org.id,
          address: m?.email || v.address,
          new_role: v.new_role,
        })
        if (error) throw error
        location.reload()
      },
    })
  const settings = (
    <>
      <Panel
        title={org.name}
        action={
          <button className="secondary" onClick={logout}>
            <LogOut />
            Ieși din cont
          </button>
        }
      >
        <div className="pad actions">
          {me.email}{' '}
          <a className="link" href="#portal">
            Portal client
          </a>
        </div>
        {orgs.length > 1 && (
          <div className="pad">
            <select aria-label="Companie" value={org.id} onChange={(e) => change(e.target.value)}>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </Panel>
      <Panel
        title="Acces în companie"
        action={me.role === 'admin' && <Add label="Membru" run={() => manage()} />}
      >
        <Table
          cols={['E-mail', 'Rol', '']}
          rows={team.map((m) => [
            m.email,
            roles[m.role],
            me.role === 'admin' && m.role !== 'admin' && (
              <button className="link" onClick={() => manage(m)}>
                Modifică
              </button>
            ),
          ])}
        />
      </Panel>
    </>
  )
  const content = {
    dashboard: <Dashboard {...c} />,
    projects: <Projects {...c} />,
    estimates: <Estimates key={arg} c={c} />,
    schedule: <Schedule key={arg} c={c} />,
    tasks: <TaskBoard c={c} team={team} />,
    purchases: <Procurement key={arg} {...c} />,
    inventory: <Stock {...c} />,
    finance: <Finance {...c} />,
    people: <People {...c} />,
    equipment: <Equipment {...c} />,
    documents: <Documents c={c} />,
    reports: <Reports c={c} />,
    settings,
    assistant: <Assistant {...c} />,
  }
  return (
    <div className="shell">
      {mobile && (
        <button className="scrim" onClick={() => toggle(false)} aria-label="Închide meniul" />
      )}
      <aside className={mobile ? 'shown' : ''}>
        <Logo />
        <button
          className="org"
          onClick={() => {
            toggle(false)
            go('settings')
          }}
        >
          <span>
            <HardHat />
          </span>
          <b>{org.name}</b>
          <ChevronsUpDown size={16} />
        </button>
        {groups.map(([group, items]) => (
          <nav key={group} aria-label={group}>
            <small>{group}</small>
            {items.map(([id, Icon]) => (
              <a
                key={id}
                href={'#' + id}
                aria-current={page === id ? 'page' : undefined}
                onClick={() => toggle(false)}
              >
                <Icon />
                {pages[id]}
                {id === 'purchases' && d.purchases.some((p) => p.status === 'requested') && (
                  <em>{d.purchases.filter((p) => p.status === 'requested').length}</em>
                )}
              </a>
            ))}
          </nav>
        ))}
        <div className="bottom">
          <button
            onClick={() => {
              toggle(false)
              location.reload()
            }}
          >
            <RefreshCw />
            Reîncarcă datele
          </button>
        </div>
      </aside>
      <div className="area">
        <div className="top">
          <button className="icon mobile" aria-label="Meniu" onClick={() => toggle(true)}>
            <Menu />
          </button>
          <button className="search" onClick={search}>
            <Search />
            <span>Caută în companie…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="spacer" />
          <button
            className="icon bell"
            aria-label="Notificări"
            onClick={() => open({ title: 'Notificări', body: <Tasks c={c} all /> })}
          >
            <Bell />
            {!!alerts && <i />}
          </button>
          <button className="profile" onClick={() => go('settings')}>
            <span>{initial(username)}</span>
            <div>
              {username}
              <small>{roles[me.role]}</small>
            </div>
            <ChevronDown size={15} />
          </button>
        </div>
        <main>
          <div className="heading">
            <div>
              <h1>{pages[page]}</h1>
              <span>
                <CalendarDays />
                {new Date().toLocaleDateString('ro-RO', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>
            {write && page === 'dashboard' && (
              <button className="primary" onClick={quick}>
                <Plus />
                Adaugă
                <ChevronDown size={15} />
              </button>
            )}
          </div>
          {content[page]}
        </main>
      </div>
      {popup && <Modal key={popup.title} popup={popup} close={() => open(null)} />}
    </div>
  )
}
