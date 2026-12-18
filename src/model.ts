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
export type Shared = {
  client_id: string | null
  client_email: string | null
  version: number
}
export type EstimateLine = {
  name: string
  unit: string
  quantity: number
  price: number
  cost: number
}
export type Estimate = Row &
  Shared & {
    code: string
    customer: string
    name: string
    location: string
    notes: string
    valid_until: string
    vat: number
    items: EstimateLine[]
    status: 'draft' | 'issued' | 'accepted' | 'declined'
    project_id: string | null
    issued_on: string | null
    decided_at: string | null
    decision_ref: string | null
  }
export type Project = Row &
  Shared & {
    name: string
    location: string
    lead: string
    deadline: string
    progress: number
    budget: number
    contract_value: number | null
    remaining_cost: number | null
    client_files: string[]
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
export type SiteTask = SiteRow & {
  start_day: string | null
  name: string
  kind: 'task' | 'defect'
  priority: 'normal' | 'urgent'
  assignee: string
  area: string
  deadline: string
  details: string
  purchase_id: string | null
  document_id: string | null
  status: 'open' | 'working' | 'review' | 'closed'
  note: string
  version: number
}
export type TaskEvent = {
  version: number
  actor: string
  created_at: string
  snapshot: SiteTask
}
export type Tables = {
  estimates: Estimate
  projects: Project
  site_tasks: SiteTask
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
  estimates: [],
  projects: [],
  site_tasks: [],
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
// Quantities have three decimals and unit prices have two. Round once per line.
export const lineBani = (quantity: number, price: number) =>
  Math.round((Math.round(quantity * 1000) * Math.round(price * 100)) / 1000)
export function ledger(d: Data) {
  return [
    ...d.entries,
    ...d.purchases
      .filter((p) => p.billed_date)
      .map((p) => ({
        ...p,
        kind: 'expense' as const,
        day: p.billed_date!,
        amount: lineBani(p.billed_qty!, p.billed_price!) / 100,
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
