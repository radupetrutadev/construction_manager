import { AlertTriangle } from 'lucide-react'
import { money, statuses } from './model'
import type { Budget } from './planning'
import { Export, Panel, Table, type Context } from './ui'

const cash = (bani: number) => money(bani / 100)

export function OrderImpact({ budget, amount }: { budget: Budget; amount: number }) {
  if (budget.missingPrice) return <small>Estimare indisponibilă · lipsesc prețuri</small>
  const left = budget.remaining - amount
  return left < 0 ? (
    <span className="bad">Depășire cu {cash(-left)}</span>
  ) : (
    <span className="balance">{cash(left)} rămași</span>
  )
}

export function ProjectBudget({ c, site }: { c: Context; site: string }) {
  const b = c.budgets.get(site)!
  const scale = Math.max(b.limit, b.expenses + b.committed)
  return (
    <Panel title="Control buget" action={<span>Buget {cash(b.limit)}</span>}>
      <div className="pad">
        {b.missingPrice && (
          <p role="alert">Lipsesc prețuri pentru unele comenzi. Reîncarcă datele.</p>
        )}
        <div className="budget-summary">
          <div>
            <small>Cheltuieli înregistrate</small>
            <strong>{cash(b.expenses)}</strong>
          </div>
          <div>
            <small>Comenzi nefacturate</small>
            <strong>{b.missingPrice ? '—' : cash(b.committed)}</strong>
          </div>
          <div>
            <small>{b.remaining < 0 ? 'Depășire de buget' : 'Disponibil după comenzi'}</small>
            <strong className={b.remaining < 0 ? 'bad' : 'balance'}>
              {b.missingPrice ? '—' : cash(Math.abs(b.remaining))}
            </strong>
          </div>
        </div>
        {!b.missingPrice && (
          <div className="budget-meter" aria-hidden="true">
            <span style={{ width: (100 * b.expenses) / scale + '%' }} />
            <span style={{ width: (100 * b.committed) / scale + '%' }} />
            {b.remaining < 0 && <i style={{ left: (100 * b.limit) / scale + '%' }} />}
          </div>
        )}
        <small>
          Comenzile sunt evaluate la prețul ales și cantitatea comandată sau recepționată. La
          facturare, valoarea facturii intră în cheltuieli o singură dată.
        </small>
        <div className="budget-meta">
          <span>
            Facturi neachitate <b>{cash(b.unpaid)}</b>
          </span>
          <span>
            Lucrări suplimentare de facturat <b>{cash(b.unbilled)}</b>
          </span>
        </div>
      </div>
      {b.orders.length > 0 && (
        <Table
          cols={['Comandă nefacturată', 'Stare', 'Valoare']}
          rows={b.orders.map(({ purchase, amount }) => [
            <button className="link" onClick={() => c.go('purchases', purchase.id)}>
              {purchase.name}
            </button>,
            statuses[purchase.status],
            cash(amount),
          ])}
        />
      )}
    </Panel>
  )
}

export function BudgetOverview({ c, site }: { c: Context; site: string }) {
  const list = c.d.projects
    .filter((p) => !site || site === p.id)
    .map((p) => ({ p, b: c.budgets.get(p.id)! }))
    .sort((a, b) => a.b.remaining - b.b.remaining)
  if (!list.length) return null
  const cols = [
    'Șantier',
    'Buget',
    'Cheltuieli',
    'Comenzi nefacturate',
    'Disponibil',
    'Facturi neachitate',
    'Lucrări de facturat',
  ]
  const rows = list.map(({ p, b }) => [
    p.name,
    b.limit / 100,
    b.expenses / 100,
    b.missingPrice ? '' : b.committed / 100,
    b.missingPrice ? '' : b.remaining / 100,
    b.unpaid / 100,
    b.unbilled / 100,
  ])
  return (
    <Panel
      title="Control buget pe șantiere"
      action={<Export name="bugete" rows={[cols, ...rows]} />}
    >
      <div className="pad">
        <small>
          Disponibilul scade cu fiecare cheltuială și comandă nefacturată. Facturile neachitate sunt
          deja incluse în cheltuieli. Lucrările de facturat nu cresc bugetul.
        </small>
      </div>
      <Table
        cols={cols}
        rows={list.map(({ p, b }) => [
          <button className="plain" onClick={() => c.go('projects', p.id + '/finance')}>
            {p.name}
          </button>,
          cash(b.limit),
          cash(b.expenses),
          b.missingPrice ? 'Preț lipsă' : cash(b.committed),
          b.missingPrice ? (
            '—'
          ) : (
            <b className={b.remaining < 0 ? 'budget-warning' : 'balance'}>
              {b.remaining < 0 && <AlertTriangle size={14} />}
              {cash(b.remaining)}
            </b>
          ),
          cash(b.unpaid),
          cash(b.unbilled),
        ])}
      />
    </Panel>
  )
}
