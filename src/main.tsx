import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import '@fontsource-variable/inter'
import './styles.css'
import './commercial.css'
import './experience.css'
import { Blueprint } from './Blueprint'
import { Building2, Users, FolderLock, ArrowRight } from 'lucide-react'
import type { Data, Org, Member } from './model'
import { client, configured, read, members, organizations, friendly } from './store'
import { Logo } from './ui'

const Workspace = lazy(() => import('./Workspace'))
const Portal = lazy(() => import('./Portal'))

function Gate({
  children,
  entry = false,
  portal = false,
}: {
  children: ReactNode
  entry?: boolean
  portal?: boolean
}) {
  return (
    <div className={entry ? 'gate entry' : 'gate'}>
      {entry && (
        <div className="entry-intro">
          <Logo />
          <div>
            <h2>{portal ? 'Urmărește lucrarea ta.' : 'De la prima ofertă la ultima recepție.'}</h2>
            <p>
              {portal
                ? 'Consultă oferta, răspunde constructorului și vezi fotografiile și progresul lucrării.'
                : 'Planifică lucrările, coordonează echipele și urmărește costurile fiecărui șantier.'}
            </p>
          </div>
          <Blueprint />
        </div>
      )}
      <section>
        {!entry && <Logo />}
        {children}
      </section>
    </div>
  )
}
function Login() {
  const [portal, setPortal] = useState(location.hash === '#portal')
  useEffect(() => {
    const change = () => setPortal(location.hash === '#portal')
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const [signup, set] = useState(false),
    [busy, wait] = useState(false),
    [msg, say] = useState('')
  return (
    <Gate entry portal={portal}>
      <div className="entry-switch" role="group" aria-label="Tip de acces">
        <button
          aria-pressed={!portal}
          onClick={() => {
            location.hash = 'dashboard'
            say('')
          }}
        >
          <Building2 /> Companie
        </button>
        <button
          aria-pressed={portal}
          onClick={() => {
            location.hash = 'portal'
            say('')
          }}
        >
          <FolderLock /> Portal client
        </button>
      </div>
      <div>
        <h1>{signup ? 'Creează un cont' : 'Autentificare'}</h1>
        <p>
          {portal
            ? 'Folosește adresa pe care ai comunicat-o constructorului.'
            : signup
              ? 'Confirmă e-mailul, apoi creează o companie sau cere acces echipei.'
              : 'Intră în spațiul de lucru al companiei tale.'}
        </p>
      </div>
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
              ? await client().auth.signUp(credentials)
              : await client().auth.signInWithPassword(credentials)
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
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Parolă
          <input
            name="password"
            type="password"
            autoComplete={signup ? 'new-password' : 'current-password'}
            required
            minLength={8}
          />
          {signup && <small>Cel puțin 8 caractere</small>}
        </label>
        {msg && <p role="status">{msg}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Se verifică…' : signup ? 'Creează cont' : 'Intră în cont'}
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
const logout = () => client().auth.signOut()
function App() {
  const [user, set] = useState<string | null>()
  useEffect(() => {
    if (!configured) return
    const { data } = client().auth.onAuthStateChange((_, session) => set(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!configured)
    return (
      <Gate>
        <h1>Serviciul este indisponibil</h1>
        <p role="alert">
          {import.meta.env.DEV
            ? 'Verifică VITE_SUPABASE_URL și VITE_SUPABASE_PUBLISHABLE_KEY în .env.local și repornește Vite.'
            : 'Autentificarea nu este disponibilă momentan. Contactează administratorul aplicației.'}
        </p>
      </Gate>
    )
  if (user === undefined) return <Gate>Se încarcă…</Gate>
  return user ? <SignedIn key={user} user={user} /> : <Login />
}
function SignedIn({ user }: { user: string }) {
  const [portal, setPortal] = useState(location.hash === '#portal')
  useEffect(() => {
    const change = () => setPortal(location.hash === '#portal')
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  return portal ? (
    <Suspense fallback={<Gate>Se încarcă…</Gate>}>
      <Portal />
    </Suspense>
  ) : (
    <Company user={user} />
  )
}
function Company({ user }: { user: string }) {
  const [orgs, set] = useState<Org[] | null>(null)
  const [chosen, choose] = useState(localStorage.getItem('structura.org.' + user))
  const [error, say] = useState('')
  useEffect(() => {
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
        <p>Creează un spațiu de lucru doar dacă administrezi o companie nouă.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const company_name = String(new FormData(e.currentTarget).get('name'))
            const { error } = await client().rpc('create_company', { company_name })
            if (error) say(friendly(error))
            else location.reload()
          }}
        >
          <label>
            Companie nouă
            <input
              name="name"
              required
              maxLength={120}
              placeholder="Denumirea companiei"
              pattern=".*\S.*"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary">Creează companie</button>
        </form>
        <div className="join-company">
          <Users />
          <div>
            <b>Lucrezi deja într-o echipă?</b>
            <p>
              Trimite administratorului e-mailul confirmat. După ce te adaugă, verifică accesul.
            </p>
            <button className="link" onClick={() => location.reload()}>
              Verifică accesul
            </button>
          </div>
        </div>
        <a className="join-company" href="#portal">
          <FolderLock />
          <div>
            <b>Sunt client</b>
            <p>Vezi ofertele și șantierele partajate.</p>
          </div>
          <ArrowRight />
        </a>
        <button type="button" className="link" onClick={logout}>
          Ieși din cont
        </button>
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
export type Tenant = { user: string; org: Org; orgs: Org[]; change: (id: string) => void }
function Loader(props: Tenant) {
  const [data, set] = useState<Data>(),
    [team, group] = useState<Member[]>([])
  const [error, say] = useState('')
  useEffect(() => {
    Promise.all([read(props.org.id), members(props.org.id)])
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
  return (
    <Suspense fallback={<Gate>Se încarcă…</Gate>}>
      <Workspace {...props} data={data} set={set} me={me} team={team} />
    </Suspense>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
