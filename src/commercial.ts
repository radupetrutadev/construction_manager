import { lineBani, type Estimate, type EstimateLine, type Project, type Tables } from './model.ts'
import type { Budget } from './planning.ts'

export const offerDay = (instant = new Date()) =>
  instant.toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' })

export const states = {
  draft: 'Ciornă',
  issued: 'Emisă',
  accepted: 'Acceptată',
  declined: 'Refuzată',
}
export type Offer = Pick<
  Estimate,
  | 'id'
  | 'name'
  | 'customer'
  | 'location'
  | 'code'
  | 'valid_until'
  | 'issued_on'
  | 'decided_at'
  | 'notes'
  | 'vat'
  | 'status'
  | 'version'
> & {
  items: Omit<EstimateLine, 'cost'>[]
}
export function amounts(items: Offer['items'], vat: number) {
  const net = items.reduce((sum, l) => sum + lineBani(l.quantity, l.price), 0)
  const tax = Math.round((net * Math.round(vat * 100)) / 10000)
  return { net, tax, gross: net + tax }
}
export const estimateCost = (items: EstimateLine[]) =>
  items.reduce((sum, l) => sum + lineBani(l.quantity, l.cost), 0)

// Project all amounts in bani. Receipts do not alter contract revenue.
export function forecast(p: Project, b: Budget, changes: Tables['changes'][]) {
  if (p.contract_value == null || b.missingPrice) return null
  const extra = changes
    .filter((x) => x.project_id === p.id && ['accepted', 'done', 'billed'].includes(x.status))
    .reduce((sum, x) => sum + Math.round(x.amount * 100), 0)
  const revenue = Math.round(p.contract_value * 100) + extra
  const known = b.expenses + b.committed
  const remaining =
    p.remaining_cost != null
      ? Math.round(p.remaining_cost * 100)
      : p.progress === 100
        ? 0
        : Math.max(
            0,
            b.limit - known,
            p.progress > 0 ? Math.round((b.expenses * 100) / p.progress) - known : 0,
          )
  const cost = known + remaining
  const profit = revenue - cost
  return { extra, revenue, known, remaining, cost, profit, margin: (profit / revenue) * 100 }
}
