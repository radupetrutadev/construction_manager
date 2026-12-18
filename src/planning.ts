import { date, fmt, ledger, lineBani, type Data, type Purchase, type SiteTask } from './model.ts'

export const taskStatus = {
  open: 'De făcut',
  working: 'În lucru',
  review: 'De verificat',
  closed: 'Închisă',
}
export const taskKind = { task: 'Sarcină', defect: 'Remediere' }
export const taskPriority = { normal: 'Normală', urgent: 'Urgentă' }
export const taskTone = { open: 'blue', working: 'orange', review: 'purple', closed: 'green' }

export const taskStart = (t: SiteTask) => t.start_day || t.deadline
export const dayDistance = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000
export const shiftDay = (day: string, n: number) => date(n, new Date(day + 'T12:00:00'))
export function conflicts(tasks: SiteTask[]) {
  const active = tasks
    .filter((t) => t.status === 'open' || t.status === 'working')
    .sort((a, b) => taskStart(a).localeCompare(taskStart(b)))
  const last = new Map<string, SiteTask>()
  const found = new Map<string, SiteTask>()
  for (const t of active) {
    const key = t.assignee.trim().toLocaleLowerCase('ro-RO').replace(/\s+/g, ' ')
    const previous = last.get(key)
    if (previous && previous.deadline >= taskStart(t)) {
      found.set(previous.id, t)
      found.set(t.id, previous)
    }
    if (!previous || previous.deadline < t.deadline) last.set(key, t)
  }
  return found
}

export function materialRisk(task: SiteTask, purchase: Purchase | undefined, now = new Date()) {
  if (!task.purchase_id || task.status === 'closed' || task.status === 'review') return ''
  if (!purchase) return 'Verifică cererea de materiale'
  if (purchase.status === 'rejected') return 'Cerere respinsă'
  if (purchase.received != null) {
    return purchase.received < purchase.quantity
      ? 'Recepționat ' +
          fmt(purchase.received) +
          ' din ' +
          fmt(purchase.quantity) +
          ' ' +
          purchase.unit
      : ''
  }
  if (purchase.needed > task.deadline) return 'Data necesarului depășește termenul'
  if (task.start_day && purchase.needed > task.start_day)
    return 'Material planificat după începerea lucrării'
  if (purchase.needed < date(0, now)) return 'Termen de livrare depășit'
  if (taskStart(task) > date(7, now)) return ''
  return purchase.status === 'ordered' ? 'Recepție neconfirmată' : 'Material necomandat'
}

export function byDeadline(a: SiteTask, b: SiteTask) {
  return (
    a.deadline.localeCompare(b.deadline) ||
    Number(b.priority === 'urgent') - Number(a.priority === 'urgent') ||
    a.name.localeCompare(b.name, 'ro')
  )
}

type Commitment = { purchase: Purchase; amount: number }
export type Budget = {
  limit: number
  expenses: number
  committed: number
  remaining: number
  orders: Commitment[]
  unbilled: number
  unpaid: number
  missingPrice: boolean
}
// Compare only invoices for the same material and unit. No unit conversions.
export function priceHistory(purchases: Purchase[], current: Purchase, now = new Date()) {
  const normalize = (s: string) => s.trim().toLocaleLowerCase('ro-RO').replace(/\s+/g, ' ')
  const material = normalize(current.name)
  const unit = normalize(current.unit)
  const from = date(-89, now),
    today = date(0, now)
  const matches = purchases
    .filter(
      (p) =>
        p.company_id === current.company_id &&
        p.id !== current.id &&
        (p.status === 'invoiced' || p.status === 'paid') &&
        p.billed_date &&
        p.billed_date >= from &&
        p.billed_date <= today &&
        p.billed_price &&
        p.billed_qty &&
        normalize(p.name) === material &&
        normalize(p.unit) === unit,
    )
    .sort((a, b) => b.billed_date!.localeCompare(a.billed_date!))
  if (!matches.length) return null
  const quantity = matches.reduce((sum, p) => sum + Math.round(p.billed_qty! * 1000), 0)
  const cost = matches.reduce(
    (sum, p) => sum + Math.round(p.billed_qty! * 1000) * Math.round(p.billed_price! * 100),
    0,
  )
  return { matches, unitPrice: Math.round(cost / quantity) / 100 }
}

export function projectBudgets(d: Data) {
  const budgets = new Map<string, Budget>()
  for (const site of d.projects) {
    const limit = Math.round(site.budget * 100)
    budgets.set(site.id, {
      limit,
      expenses: 0,
      committed: 0,
      remaining: limit,
      orders: [],
      unbilled: 0,
      unpaid: 0,
      missingPrice: false,
    })
  }
  for (const entry of ledger(d)) {
    const b = budgets.get(entry.project_id)
    if (b && entry.kind === 'expense') b.expenses += Math.round(entry.amount * 100)
  }
  const prices = new Map(d.quotes.map((q) => [q.id, q.price]))
  for (const p of d.purchases) {
    const b = budgets.get(p.project_id)
    if (!b) continue
    if (p.status === 'invoiced') b.unpaid += lineBani(p.billed_qty!, p.billed_price!)
    if (p.status !== 'ordered' && p.status !== 'delivered') continue
    const price = prices.get(p.quote_id || '')
    if (price == null) {
      b.missingPrice = true
      continue
    }
    const amount = lineBani(p.received ?? p.quantity, price)
    b.orders.push({ purchase: p, amount })
    b.committed += amount
  }
  for (const change of d.changes) {
    const b = budgets.get(change.project_id)
    if (b && change.status === 'done') b.unbilled += Math.round(change.amount * 100)
  }
  for (const b of budgets.values()) b.remaining = b.limit - b.expenses - b.committed
  return budgets
}
