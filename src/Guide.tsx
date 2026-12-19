import { useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderLock,
  ShoppingCart,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { pages, type Page, type Context } from './ui'
import { Blueprint } from './Blueprint'
import { states } from './commercial'

export const descriptions: Record<Page, string> = {
  dashboard: 'Urmărește activitatea companiei și vezi ce necesită atenție.',
  estimates: 'Pregătește oferta pentru client și transformă un deviz acceptat în șantier.',
  projects: 'Deschide un șantier pentru sarcini, costuri, documente și accesul clientului.',
  tasks: 'Atribuie lucrări și remedieri, apoi verifică rezultatul înainte de închidere.',
  schedule: 'Vezi când lucrează fiecare echipă și unde se suprapun activitățile.',
  purchases: 'Urmărește fiecare cerere de materiale de la aprobare până la plata facturii.',
  inventory: 'Vezi materialele recepționate și scade din stoc cantitățile folosite.',
  finance: 'Compară bugetele, estimează profitul și urmărește încasările și cheltuielile.',
  people: 'Gestionează angajații și orele lucrate. Accesul în aplicație se acordă din Setări.',
  equipment: 'Atribuie utilajele șantierelor și urmărește datele de revizie.',
  documents:
    'Păstrează fișierele pe șantiere. Doar cele selectate de administrator ajung în portal.',
  reports: 'Notează lucrările de azi și câți oameni au fost pe șantier.',
  assistant: 'Alege o întrebare pentru a vedea răspunsul calculat din datele companiei.',
  settings: 'Gestionează contul, compania și permisiunile colegilor.',
}

type Topic = {
  title: string
  subtitle: string
  icon: LucideIcon
  tone: string
  steps: [Page, string][]
}
const topics: Topic[] = [
  {
    title: 'De la ofertă la șantier',
    subtitle: 'Devize, aprobare și contract',
    icon: FileText,
    tone: 'blue',
    steps: [
      [
        'estimates',
        'Adaugă lucrările, cantitățile, costurile și prețurile. Clientul vede prețurile de vânzare, iar costurile rămân interne.',
      ],
      [
        'estimates',
        'Emite oferta pentru a fixa prețurile. Salvează un PDF sau cere administratorului să o partajeze în portal. Înregistrează răspunsul primit separat doar dacă nu vine prin portal.',
      ],
      [
        'projects',
        'Din oferta acceptată, alege „Creează șantier”. Costurile devin bugetul, iar valoarea fără TVA devine contractul. Dacă ai deja contractul, poți crea șantierul direct.',
      ],
    ],
  },
  {
    title: 'Activitatea pe șantier',
    subtitle: 'Sarcini, calendar și rapoarte',
    icon: ClipboardCheck,
    tone: 'green',
    steps: [
      [
        'projects',
        'Alege șantierul. În Activitate vezi sarcinile deschise, cererile de materiale și rapoartele zilnice.',
      ],
      [
        'tasks',
        'Creează o sarcină sau o remediere. Alege responsabilul și termenul, apoi asociază materialul sau fotografia relevantă.',
      ],
      [
        'schedule',
        'Apasă pe o bară pentru a schimba perioada. Portocaliul semnalează suprapuneri sau probleme cu materialele.',
      ],
      [
        'reports',
        'Notează activitatea și numărul de muncitori la sfârșitul zilei. Exportă rapoartele în CSV.',
      ],
    ],
  },
  {
    title: 'Materiale și stocuri',
    subtitle: 'Cereri, comenzi și facturi',
    icon: ShoppingCart,
    tone: 'orange',
    steps: [
      [
        'purchases',
        'Creează câte o cerere pentru fiecare material. După aprobare, adaugă furnizori și compară prețurile înainte de a selecta oferta.',
      ],
      [
        'inventory',
        'Înregistrează recepția finală în Aprovizionare. Materialul intră în stocul șantierului. În Gestiune înregistrezi cât ai folosit.',
      ],
      [
        'purchases',
        'Adaugă factura manual sau importă XML e-Factura. Verifică diferențele și marchează plata după ce ai efectuat-o.',
      ],
    ],
  },
  {
    title: 'Buget și profit',
    subtitle: 'Cheltuieli, încasări și prognoze',
    icon: Wallet,
    tone: 'purple',
    steps: [
      [
        'finance',
        'Înregistrează încasările și cheltuielile manuale. Facturile din Aprovizionare apar automat în registru. Evită dublarea lor.',
      ],
      [
        'projects',
        'Deschide „Buget și profit” pe șantier. Completează contractul inițial și costurile viitoare neangajate. Adaugă separat lucrările suplimentare.',
      ],
      [
        'assistant',
        'Verifică bugetul disponibil după comenzi și facturile rămase de plată. Soldul arată încasările minus cheltuielile, iar profitul estimat ține cont de contract și costurile viitoare.',
      ],
    ],
  },
  {
    title: 'Echipă și utilaje',
    subtitle: 'Acces, pontaj și revizii',
    icon: Users,
    tone: 'green',
    steps: [
      [
        'settings',
        'Administratorul poate adăuga colegi cu e-mail confirmat. Un cititor vede toate datele interne. Un manager poate și modifica datele operaționale.',
      ],
      [
        'people',
        'Adaugă angajații pentru pontaj, apoi notează orele pe fiecare șantier. Înregistrarea unui angajat nu îi creează un cont.',
      ],
      [
        'equipment',
        'Alocă utilajele și introdu următoarea revizie. Panoul general semnalează reviziile scadente în următoarele șapte zile.',
      ],
    ],
  },
  {
    title: 'Acces pentru client',
    subtitle: 'Portal, fotografii și documente',
    icon: FolderLock,
    tone: 'blue',
    steps: [
      [
        'documents',
        'Încarcă fotografii și PDF-uri pe șantier. Acestea sunt interne până când administratorul selectează ce partajează.',
      ],
      [
        'projects',
        'Clientul își confirmă contul. Administratorul deschide „Documente și client” pe șantier, alege „Acordă acces”, selectează fișierele și trimite linkul manual.',
      ],
      [
        'estimates',
        'Accesul la oferta emisă se acordă separat, din deviz. Pentru acces doar la portal, clientul trebuie să rămână în afara listei de membri ai companiei.',
      ],
    ],
  },
]
function TopicList({ choose }: { choose: (topic: Topic) => void }) {
  return (
    <div className="topic-list">
      {topics.map((topic) => (
        <button key={topic.title} onClick={() => choose(topic)}>
          <span className={'tile ' + topic.tone}>
            <topic.icon />
          </span>
          <span>
            <b>{topic.title}</b>
            <small>{topic.subtitle}</small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </div>
  )
}

function Guide({ c, current, initial }: { c: Context; current?: Page; initial?: Topic }) {
  const topicPage =
    current === 'projects'
      ? c.section === 'finance'
        ? 'finance'
        : c.section === 'files'
          ? 'documents'
          : 'tasks'
      : current
  const [selected, select] = useState(
    initial || topics.find((t) => t.steps.some(([page]) => page === topicPage)),
  )
  if (!selected) return <TopicList choose={select} />
  return (
    <div className="guide-detail">
      <button className="link" onClick={() => select(undefined)}>
        <ArrowLeft /> Toate ghidurile
      </button>
      <h3>{selected.title}</h3>
      <ol>
        {selected.steps.map(([page, description], i) => (
          <li key={i}>
            <p>{description}</p>
            <button
              className="link"
              onClick={() => {
                c.open(null)
                if (current === 'projects' && c.arg) {
                  if (page === 'tasks') {
                    c.go('tasks', 'site-' + c.arg)
                    return
                  }
                  if (page === 'schedule') {
                    c.go('schedule', c.arg)
                    return
                  }
                  if (page === 'documents') {
                    c.go('projects', c.arg + '/files')
                    return
                  }
                }
                if (current !== page) c.go(page)
              }}
            >
              {pages[page]} <ArrowUpRight />
            </button>
          </li>
        ))}
      </ol>
      {!c.write && (
        <p>Ai acces de citire. Un manager sau administrator poate face modificările descrise.</p>
      )}
    </div>
  )
}
export function openGuide(c: Context, current?: Page, initial?: Topic) {
  c.open({ title: 'Ghid Structura', body: <Guide c={c} current={current} initial={initial} /> })
}

export function NeedsSite({ c }: { c: Context }) {
  return (
    <section className="card needs-site">
      <span className="tile green">
        <Building2 />
      </span>
      <h2>Începe cu un șantier</h2>
      <p>
        {c.write
          ? 'Pentru această secțiune ai nevoie de un șantier. Îl poți crea acum sau îl poți genera dintr-un deviz acceptat.'
          : 'Vei vedea datele aici după ce echipa adaugă primul șantier.'}
      </p>
      {c.write && (
        <div className="actions">
          <button className="primary" onClick={() => c.create('projects')}>
            Adaugă primul șantier
          </button>
          <button className="secondary" onClick={() => c.go('estimates')}>
            Vezi devizele
          </button>
        </div>
      )}
    </section>
  )
}

export function Welcome({ c }: { c: Context }) {
  const estimates = c.d.estimates.filter((e) => e.status !== 'declined')
  const latest = estimates.find((e) => e.status === 'accepted') || estimates[0]
  return (
    <>
      <section className="welcome">
        <Blueprint />
        <div>
          <small>{c.companyName}</small>
          <h2>{c.write ? 'Cu ce vrei să începi?' : 'Bun venit în Structura'}</h2>
          <p>
            {c.write
              ? 'Ai deja un contract? Adaugă șantierul și bugetul. Dacă încă negociezi lucrarea, pregătește un deviz pentru client.'
              : 'Ai acces de citire. Aici vei vedea activitatea, bugetele și alertele după ce echipa adaugă primul șantier.'}
          </p>
          {c.write && (
            <div className="actions">
              <button className="primary" onClick={() => c.create('projects')}>
                Adaugă primul șantier
              </button>
              <button className="secondary" onClick={() => c.go('estimates', 'new')}>
                <FileText /> Creează un deviz
              </button>
            </div>
          )}
        </div>
      </section>
      {latest && (
        <button className="card continue-offer" onClick={() => c.go('estimates', latest.id)}>
          <span className="tile blue">
            <FileText />
          </span>
          <span>
            <small>
              {states[latest.status]} · {latest.customer}
            </small>
            {latest.code} · {latest.name}
          </span>
          <span className="link">
            {latest.status === 'accepted' && c.write ? 'Deschide pentru conversie' : 'Vezi oferta'}
          </span>
          <ChevronRight />
        </button>
      )}
      <section className="discover">
        <h2>Descoperă platforma</h2>
        <p>Alege un subiect pentru instrucțiuni și acces direct la secțiunile potrivite.</p>
        <TopicList choose={(t) => openGuide(c, undefined, t)} />
      </section>
    </>
  )
}

export function Workflow({
  steps,
  active,
  hint,
  finished = false,
}: {
  steps: string[]
  active: number
  hint: string
  finished?: boolean
}) {
  return (
    <div className="workflow">
      <ol aria-label="Etapele procesului">
        {steps.map((label, i) => (
          <li
            key={label}
            aria-current={i === active ? 'step' : undefined}
            className={i < active || finished ? 'done' : ''}
          >
            <span>{i < active || finished ? <Check /> : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <p>{hint}</p>
    </div>
  )
}
