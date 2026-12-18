import { createRoot } from 'react-dom/client'
import { useEffect, useState, type ReactNode } from 'react'
import {
  LayoutDashboard,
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
import '@fontsource-variable/inter'
import './styles.css'
import { type Data, type Org, type Member, initial, demoOrg, demoUser } from './model'
import { db, configurationError, read, members, organizations, save, friendly } from './store'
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

function Gate({ children }: { children: ReactNode }) {
  return (
    <div className="gate">
      <section>
        <Logo />
        {children}
      </section>
    </div>
  )
}
function Login() {
  const [signup, set] = useState(false),
    [busy, wait] = useState(false),
    [msg, say] = useState('')
  return (
    <Gate>
      <h1>{signup ? 'Creează un cont' : 'Autentificare'}</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          wait(true)
          say('')
          const form = new FormData(e.currentTarget)
          const credentials = {
            email: String(form.get('email')).trim(),
            password: String(form.get('password')),
          }
          try {
            const { error } = signup
              ? await db!.auth.signUp(credentials)
              : await db!.auth.signInWithPassword(credentials)
            if (error) throw error
            if (signup) say('Verifică mesajul de confirmare din e-mail.')
          } catch (err) {
            say(friendly(err))
          } finally {
            wait(false)
          }
        }}
      >
        <label>
          E-mail
          <input name="email" type="email" required />
        </label>
        <label>
          Parolă
          <input name="password" type="password" required minLength={8} />
        </label>
        {msg && <p role="status">{msg}</p>}
        <button className="primary" disabled={busy}>
          {signup ? 'Creează cont' : 'Intră în cont'}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            set(!signup)
            say('')
          }}
        >
          {signup ? 'Am deja cont' : 'Creează un cont'}
        </button>
      </form>
    </Gate>
  )
}
const logout = () => db?.auth.signOut()
function App() {
  const [user, set] = useState<string | null | undefined>(db ? undefined : 'demo')
  useEffect(() => {
    if (!db) return
    const { data } = db.auth.onAuthStateChange((_, session) => set(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  if (configurationError)
    return (
      <Gate>
        <p role="alert">{configurationError}</p>
      </Gate>
    )
  if (user === undefined) return <Gate>Se încarcă…</Gate>
  return user ? <Company key={user} user={user} /> : <Login />
}
function Company({ user }: { user: string }) {
  const [orgs, set] = useState<Org[] | null>(db ? null : [demoOrg])
  const [chosen, choose] = useState(localStorage.getItem('structura.org.' + user))
  const [error, say] = useState('')
  useEffect(() => {
    if (db)
      organizations()
        .then(set)
        .catch((e) => say(friendly(e)))
  }, [])
  if (!orgs)
    return (
      <Gate>
        {error || 'Se încarcă…'}
        {error && (
          <button className="secondary" onClick={logout}>
            Ieși din cont
          </button>
        )}
      </Gate>
    )
  if (!orgs.length)
    return (
      <Gate>
        <h1>Compania ta</h1>
        <p>
          Pentru acces la o companie existentă, trimite administratorului adresa contului tău
          confirmat și reîncarcă pagina după ce te adaugă.
        </p>
        <button className="secondary" onClick={() => location.reload()}>
          Verifică accesul
        </button>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const company_name = String(new FormData(e.currentTarget).get('name'))
            const { error } = await db!.rpc('create_company', { company_name })
            if (error) say(friendly(error))
            else location.reload()
          }}
        >
          <label>
            Companie nouă
            <input name="name" required maxLength={120} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary">Creează companie</button>
          <button type="button" className="link" onClick={logout}>
            Ieși din cont
          </button>
        </form>
      </Gate>
    )
  const current = orgs.find((o) => o.id === chosen) || orgs[0]
  return (
    <Loader
      key={current.id}
      user={user}
      org={current}
      orgs={orgs}
      change={(id) => {
        localStorage.setItem('structura.org.' + user, id)
        choose(id)
        location.hash = 'dashboard'
      }}
    />
  )
}
type Tenant = { user: string; org: Org; orgs: Org[]; change: (id: string) => void }
function Loader(props: Tenant) {
  const [data, set] = useState<Data>(),
    [team, group] = useState<Member[]>([])
  const [error, say] = useState('')
  useEffect(() => {
    Promise.all([read(props.org.id), db ? members(props.org.id) : [demoUser]])
      .then(([d, m]) => {
        group(m)
        set(d)
      })
      .catch((e) => say(friendly(e)))
  }, [props.org.id])
  const me = team.find((m) => m.user_id === props.user)
  if (!data || !me)
    return (
      <Gate>
        {error || (data ? 'Acces revocat.' : 'Se încarcă…')}
        <button className="secondary" onClick={() => location.reload()}>
          Reîncarcă
        </button>
      </Gate>
    )
  return <Workspace {...props} data={data} set={set} me={me} team={team} />
}
const groups: [string, [Page, LucideIcon][]][] = [
  [
    'General',
    [
      ['dashboard', LayoutDashboard],
      ['projects', Building2],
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
function Workspace({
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
  const c: Context = {
    d,
    write,
    arg,
    open,
    go,
    create,
    site: (id) => d.projects.find((p) => p.id === id)?.name || '—',
    save: saveRow,
    org: org.id,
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
              ['purchases', 'Cerere de materiale', ShoppingCart],
              ['entries', 'Înregistrare financiară', Wallet],
              ['reports', 'Raport zilnic', ClipboardList],
              ['documents', 'Document nou', FolderClosed],
              ['people', 'Angajat nou', Users],
              ['equipment', 'Utilaj nou', Truck],
            ] as [string, string, LucideIcon][]
          ).map(([k, label, Icon]) => (
            <button key={k} onClick={() => create(k)}>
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
        const { error } = await db!.rpc('manage_member', {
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
          db && (
            <button className="secondary" onClick={logout}>
              <LogOut />
              Ieși din cont
            </button>
          )
        }
      >
        <div className="pad">
          {db
            ? 'Supabase · ' + me.email
            : 'Mod demonstrativ. Datele fictive și modificările sunt păstrate doar în acest browser. Folosește exclusiv date de test.'}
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
        action={db && me.role === 'admin' && <Add label="Membru" run={() => manage()} />}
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
          {!db && (
            <button className="demo" onClick={() => go('settings')}>
              <i />
              Mod demo
            </button>
          )}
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
createRoot(document.getElementById('root')!).render(<App />)
