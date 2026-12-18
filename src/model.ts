export const statuses = {
  requested: 'De aprobat',
  approved: 'În ofertare',
  ordered: 'Comandat',
  delivered: 'Recepționat',
  invoiced: 'Facturat',
  paid: 'Achitat',
  rejected: 'Respins',
}
export type Status = keyof typeof statuses
export type Member = {
  company_id: string
  user_id: string
  email: string
  role: 'admin' | 'manager' | 'viewer'
}
export type Org = { id: string; name: string }
export type Row = { id: string; company_id: string; created_at: string }
export type Project = Row & {
  name: string
  location: string
  lead: string
  deadline: string
  progress: number
  budget: number
}
export type Purchase = Row & {
  project_id: string
  name: string
  quantity: number
  unit: string
  needed: string
  status: Status
  version: number
  consumed: number
  quote_id?: string
  received?: number
  invoice?: string
  billed_qty?: number
  billed_price?: number
  billed_date?: string
  review?: string
}
type SiteRow = Row & { project_id: string }
export type Tables = {
  projects: Project
  changes: SiteRow & {
    name: string
    amount: number
    status: 'proposed' | 'accepted' | 'done' | 'billed' | 'declined'
    approval?: string
    invoice?: string
  }
  reports: SiteRow & { day: string; name: string; workers: number }
  purchases: Purchase
  suppliers: Row & { name: string; contact: string }
  quotes: Row & { supplier_id: string; purchase_id: string; price: number }
  entries: SiteRow & { kind: 'income' | 'expense'; amount: number; name: string; day: string }
  people: Row & { name: string; job: string }
  shifts: SiteRow & { day: string; hours: number; person_id: string }
  equipment: SiteRow & { name: string; code: string; service: string }
  documents: SiteRow & { name: string; path: string }
  purchase_history: Row & { purchase_id: string; snapshot: Purchase }
}
export type Key = keyof Tables
export type Data = { [K in Key]: Tables[K][] }
export const empty = (): Data => ({
  projects: [],
  changes: [],
  reports: [],
  purchases: [],
  suppliers: [],
  quotes: [],
  entries: [],
  people: [],
  shifts: [],
  equipment: [],
  documents: [],
  purchase_history: [],
})
export const date = (offset = 0, base = new Date()) => {
  const d = new Date(base)
  d.setDate(d.getDate() + offset)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export const fmt = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 3 })
export const money = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2 }) + ' lei'
export const shortDate = (s: string) =>
  new Date(s.slice(0, 10) + 'T12:00:00').toLocaleDateString('ro-RO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
export const initial = (s: string) =>
  s
    .split(/[ .@-]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')
export function mismatch(p: Purchase, d: Data) {
  return (
    !!p.invoice &&
    (p.billed_qty !== p.received ||
      p.quantity !== p.billed_qty ||
      p.billed_price !== d.quotes.find((q) => q.id === p.quote_id)?.price)
  )
}
export function ledger(d: Data) {
  return [
    ...d.entries,
    ...d.purchases
      .filter((p) => p.billed_date)
      .map((p) => ({
        ...p,
        kind: 'expense' as const,
        day: p.billed_date!,
        amount: Math.round(p.billed_qty! * p.billed_price! * 100) / 100,
        name: p.name + ' · ' + p.invoice,
      })),
  ].sort((a, b) => b.day.localeCompare(a.day))
}
export function totals(rows: ReturnType<typeof ledger>) {
  const sum = (k: string) =>
    rows.reduce((s, r) => s + (r.kind === k ? Math.round(r.amount * 100) : 0), 0) / 100
  return { income: sum('income'), expense: sum('expense') }
}
export function series(rows: ReturnType<typeof ledger>, months: number) {
  const now = new Date()
  return Array.from({ length: months }, (_, i) => {
    const start = new Date(now.getFullYear(), now.getMonth() + i - months + 1, 1)
    return {
      month: start.toLocaleDateString('ro-RO', { month: 'short' }),
      ...totals(rows.filter((r) => r.day.startsWith(date(0, start).slice(0, 7)))),
    }
  })
}
export const demoOrg = { id: 'demo', name: 'Nord Construct' }
export const demoUser = {
  company_id: 'demo',
  user_id: 'demo',
  role: 'admin',
  email: 'andrei.popescu@example.com',
} as Member
export function demo(): Data {
  const d = empty()
  const row = (id: string) => ({ id, company_id: 'demo', created_at: new Date().toISOString() })
  d.projects = [
    {
      ...row('a'),
      name: 'Ansamblul Rezidențial Nord',
      location: 'Pipera, Ilfov',
      lead: 'Andrei Pavel',
      progress: 72,
      deadline: date(65),
      budget: 1250000,
    },
    {
      ...row('b'),
      name: 'Hala Logistică Vest',
      location: 'Chiajna, Ilfov',
      lead: 'Maria Ionescu',
      progress: 45,
      deadline: date(118),
      budget: 980000,
    },
    {
      ...row('c'),
      name: 'Centrul Medical Victoria',
      location: 'Sector 1, București',
      lead: 'Radu Popa',
      progress: 88,
      deadline: date(21),
      budget: 740000,
    },
    {
      ...row('d'),
      name: 'Birouri Riverside',
      location: 'Sector 6, București',
      lead: 'Elena Stan',
      progress: 24,
      deadline: date(245),
      budget: 1680000,
    },
  ]
  d.changes = [
    {
      ...row('change'),
      project_id: 'a',
      name: 'Iluminat suplimentar parcare',
      amount: 12500,
      status: 'accepted',
      approval: 'Act adițional 2',
    },
  ]
  d.suppliers = ['Metal Pro', 'Beton Grup', 'Depozit Sud'].map((name, i) => ({
    ...row('s' + i),
    name,
    contact: 'ofertare@furnizor' + i + '.example',
  }))
  d.purchases = (
    ['requested', 'invoiced', 'ordered', 'approved', 'delivered', 'requested'] as Status[]
  ).map((status, i) => ({
    ...row('p' + i),
    name: [
      'Ciment Portland',
      'Oțel beton Ø12',
      'Cărămidă ceramică',
      'Vată minerală',
      'Plăci gips-carton',
      'Beton C25/30',
    ][i],
    project_id: 'abcabd'[i],
    status,
    quantity: [200, 1500, 800, 400, 120, 55][i],
    unit: ['saci', 'kg', 'buc', 'm²', 'buc', 'm³'][i],
    needed: date([1, -3, -1, 5, 0, 4][i]),
    version: 0,
    consumed: 0,
    ...([1, 2, 4].includes(i) ? { quote_id: 'q' + i } : {}),
    ...(i === 1
      ? {
          received: 1450,
          billed_qty: 1500,
          billed_price: 4.5,
          billed_date: date(),
          invoice: 'MP-408',
        }
      : {}),
    ...(i === 4 ? { received: 120, consumed: 30 } : {}),
  }))
  d.quotes = [1, 2, 3, 4, 5].map((i) => ({
    ...row('q' + i),
    purchase_id: 'p' + (i === 5 ? 3 : i),
    supplier_id: 's' + [0, 0, 1, 1, 2, 2][i],
    price: [0, 4.5, 8, 36, 45, 33][i],
  }))
  const now = new Date()
  const income = [85, 142, 119, 178, 151, 192, 185, 260, 218, 341, 305, 412]
  const expense = [51, 63, 80, 113, 104, 161, 110, 145, 124, 206, 173, 255]
  for (let j = 0; j < 12; j++)
    for (const kind of ['income', 'expense'] as const) {
      const day = date(0, new Date(now.getFullYear(), now.getMonth() - 11 + j, 1))
      d.entries.push({
        ...row(kind + j),
        name: kind === 'income' ? 'Încasare etapă' : 'Execuție și materiale',
        amount: (kind === 'income' ? income : expense)[j] * 1000,
        kind,
        day,
        project_id: 'abcd'[j % 4],
      })
    }
  d.people = [
    'Andrei Pavel',
    'Maria Ionescu',
    'Radu Popa',
    'Elena Stan',
    'Tudor Matei',
    'Vlad Pop',
  ].map((name, i) => ({ ...row('e' + i), name, job: i < 4 ? 'Șef de șantier' : 'Electrician' }))
  d.shifts = d.people.map((p, i) => ({
    ...row('t' + i),
    person_id: p.id,
    project_id: 'abcdab'[i],
    day: date(),
    hours: 8,
  }))
  d.equipment = ['Excavator CAT 320', 'Generator electric', 'Macara turn'].map((name, i) => ({
    ...row('u' + i),
    code: 'UT-00' + (i + 1),
    name,
    project_id: 'acd'[i],
    service: date([3, 40, 90][i]),
  }))
  d.reports = [
    {
      ...row('r'),
      name: 'Finalizare armare planșeu la etajul 3.',
      project_id: 'a',
      day: date(),
      workers: 12,
    },
  ]
  return d
}
