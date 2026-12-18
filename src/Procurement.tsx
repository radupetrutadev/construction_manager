import { useState } from 'react'
import {
  date,
  fmt,
  shortDate,
  money,
  mismatch,
  lineBani,
  statuses,
  type Purchase,
  type Status,
} from './model'
import { OrderImpact } from './Budget'
import { priceHistory } from './planning'
import {
  Add,
  Panel,
  Table,
  Tag,
  info,
  num,
  day,
  select,
  text,
  options,
  cost,
  type Context,
} from './ui'
const tones = {
  requested: 'orange',
  approved: 'blue',
  ordered: 'blue',
  delivered: 'green',
  invoiced: 'orange',
  paid: 'green',
  rejected: 'red',
}
export const pending = (p: Purchase) => !['paid', 'rejected'].includes(p.status)
export function Procurement(c: Context) {
  const { d, go, open, save, write, site, create, arg } = c
  const [filter, set] = useState(arg === 'requested' ? 'requested' : '')
  const p = d.purchases.find((r) => r.id === arg)
  const supplier = (id: string) => d.suppliers.find((s) => s.id === id)?.name
  if (!p)
    return (
      <>
        <Panel
          title="Cereri și comenzi"
          action={
            <div className="actions">
              <select aria-label="Etapă" value={filter} onChange={(e) => set(e.target.value)}>
                <option value="">Toate etapele</option>
                {Object.entries(statuses).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
              {write && <Add label="Cerere nouă" run={() => create('purchases')} />}
            </div>
          }
        >
          <Table
            cols={['Material', 'Șantier', 'Cantitate', 'Necesar la', 'Etapă', '']}
            rows={d.purchases
              .filter((r) => !filter || r.status === filter)
              .map((r) => [
                <button className="plain" onClick={() => go('purchases', r.id)}>
                  {r.name}
                </button>,
                site(r.project_id),
                fmt(r.quantity) + ' ' + r.unit,
                <span className={r.needed < date() && !r.received && pending(r) ? 'bad' : ''}>
                  {shortDate(r.needed)}
                </span>,
                <Tag tone={tones[r.status]}>{statuses[r.status]}</Tag>,
                <button className="link" onClick={() => go('purchases', r.id)}>
                  Detalii
                </button>,
              ])}
          />
        </Panel>
        <Panel
          title="Furnizori"
          action={write && <Add label="Furnizor nou" run={() => create('suppliers')} />}
        >
          <Table
            cols={['Denumire', 'Contact', 'Oferte']}
            rows={d.suppliers.map((s) => [
              s.name,
              s.contact,
              d.quotes.filter((q) => q.supplier_id === s.id).length,
            ])}
          />
        </Panel>
      </>
    )
  const quotes = d.quotes.filter((q) => q.purchase_id === p.id).sort((a, b) => a.price - b.price)
  const chosen = quotes.find((q) => q.id === p.quote_id)
  const budget = c.budgets.get(p.project_id)!
  const linked = d.site_tasks.filter((t) => t.purchase_id === p.id && t.status !== 'closed')
  const diff = mismatch(p, d)
  const advance = (status: Status, patch: Partial<Purchase> = {}) =>
    save('purchases', { status, ...patch }, p.id)
  const stage = p.status
  const reference = stage === 'approved' ? priceHistory(d.purchases, p) : null
  const benchmark = reference && lineBani(p.quantity, reference.unitPrice)
  const actions = () => {
    switch (stage) {
      case 'requested':
        return (
          <>
            <button
              className="secondary bad"
              onClick={() =>
                open({
                  title: 'Respingi cererea?',
                  submit: 'Respinge',
                  action: () => advance('rejected'),
                })
              }
            >
              Respinge
            </button>
            <button
              className="primary"
              onClick={() =>
                open({
                  title: 'Aprobi cererea?',
                  body: (
                    <p>
                      {p.name} · {p.quantity} {p.unit}
                    </p>
                  ),
                  submit: 'Aprobă',
                  action: () => advance('approved'),
                })
              }
            >
              Aprobă cererea
            </button>
          </>
        )
      case 'approved': {
        const available = d.suppliers.filter((s) => !quotes.some((q) => q.supplier_id === s.id))
        return (
          <>
            <button className="secondary" onClick={() => create('suppliers')}>
              Furnizor nou
            </button>
            {!!available.length && (
              <Add
                label="Adaugă ofertă"
                run={() =>
                  open({
                    title: 'Adaugă ofertă',
                    fields: [
                      select('supplier_id', 'Furnizor', options(available)),
                      num('price', 'Preț total pe unitate (lei)'),
                    ],
                    action: (v) =>
                      save('quotes', {
                        purchase_id: p.id,
                        supplier_id: v.supplier_id,
                        price: +v.price,
                      }),
                  })
                }
              />
            )}
          </>
        )
      }
      case 'ordered':
        return (
          <button
            className="primary"
            onClick={() =>
              open({
                title: 'Recepție materiale',
                body: (
                  <p>
                    Confirmă cantitatea totală primită. Această comandă permite o singură recepție
                    finală.
                  </p>
                ),
                fields: [
                  num('received', 'Cantitate primită (' + p.unit + ')', p.quantity, 0.001, 0.001),
                ],
                action: (v) => advance('delivered', { received: +v.received }),
              })
            }
          >
            Înregistrează recepția
          </button>
        )
      case 'delivered':
        return (
          <button
            className="primary"
            onClick={() =>
              open({
                title: 'Înregistrează factura',
                fields: [
                  text('invoice', 'Număr factură'),
                  day('billed_date', 'Data facturii'),
                  num('billed_qty', 'Cantitate facturată', p.received, 0.001, 0.001),
                  num('billed_price', 'Preț unitar (lei)', chosen?.price),
                ],
                action: (v) =>
                  advance('invoiced', {
                    invoice: v.invoice,
                    billed_qty: +v.billed_qty,
                    billed_price: +v.billed_price,
                    billed_date: v.billed_date,
                  }),
              })
            }
          >
            Adaugă factura
          </button>
        )
      case 'invoiced':
        return (
          <button
            className="primary"
            onClick={() =>
              open({
                title: 'Confirmă plata',
                body: (
                  <p>
                    Înregistrezi o plată deja efectuată de {money(cost(p))}. Aplicația nu transferă
                    bani.
                  </p>
                ),
                fields: diff ? [text('review', 'Justificarea diferențelor')] : [],
                submit: 'Confirmă plata',
                action: (v) => advance('paid', diff ? { review: v.review } : {}),
              })
            }
          >
            Marchează achitată
          </button>
        )
    }
  }
  return (
    <>
      <button className="link" onClick={() => go('purchases')}>
        ← Toate cererile
      </button>
      <Panel title={p.name} action={<Tag tone={tones[stage]}>{statuses[stage]}</Tag>}>
        {info([
          ['Șantier', site(p.project_id)],
          ['Necesar la', shortDate(p.needed)],
          ['Cantitate solicitată', fmt(p.quantity) + ' ' + p.unit],
          [
            'Ofertă selectată',
            chosen
              ? supplier(chosen.supplier_id) + ' · ' + money(chosen.price) + '/ ' + p.unit
              : '—',
          ],
          ['Recepționat', p.received ? fmt(p.received) + ' ' + p.unit : '—'],
          [
            'Factură',
            p.invoice
              ? p.invoice +
                ' · ' +
                fmt(p.billed_qty!) +
                ' × ' +
                money(p.billed_price!) +
                ' = ' +
                money(cost(p))
              : '—',
          ],
        ])}
        {diff && (
          <div className="notice">
            Diferență între comandă, recepție și factură.{' '}
            {p.review || 'Verifică prețul și cantitățile înainte de plată.'}
          </div>
        )}
        {write && pending(p) && <div className="pad actions">{actions()}</div>}
      </Panel>
      {linked.length > 0 && (
        <Panel title="Sarcini dependente">
          <Table
            cols={['Activitate', 'Responsabil', 'Termen', 'Materiale']}
            rows={linked.map((t) => [
              <button className="link" onClick={() => go('tasks', t.id)}>
                {t.name}
              </button>,
              t.assignee,
              shortDate(t.deadline),
              c.risks.get(t.id) || '—',
            ])}
          />
        </Panel>
      )}
      {(stage === 'approved' || quotes.length > 0) && (
        <Panel title="Comparație oferte">
          {stage === 'approved' && (
            <div className="pad">
              {!budget.missingPrice && (
                <div className="budget-meta quote-limit">
                  <span>
                    Disponibil după comenzi <b>{money(budget.remaining / 100)}</b>
                  </span>
                  {budget.remaining > 0 && (
                    <span>
                      Preț maxim în buget{' '}
                      <b>
                        {money(
                          Math.floor((budget.remaining * 1000) / Math.round(p.quantity * 1000)) /
                            100,
                        )}{' '}
                        / {p.unit}
                      </b>
                    </span>
                  )}
                </div>
              )}
              {reference && (
                <details className="quote-reference">
                  <summary>
                    Preț mediu facturat în ultimele 90 de zile ·{' '}
                    <b>
                      {money(reference.unitPrice)} / {p.unit}
                    </b>{' '}
                    · {reference.matches.length}{' '}
                    {reference.matches.length === 1 ? 'factură' : 'facturi'}
                  </summary>
                  <p>
                    Media este ponderată cu cantitățile facturate pe toate șantierele pentru aceeași
                    denumire și unitate. Verifică dacă prețurile includ aceleași condiții de
                    transport și TVA.
                  </p>
                  {reference.matches.map((r) => (
                    <button key={r.id} className="link" onClick={() => go('purchases', r.id)}>
                      {shortDate(r.billed_date!)} · {site(r.project_id)} · {r.invoice} ·{' '}
                      {fmt(r.billed_qty!)} {r.unit} × {money(r.billed_price!)}
                    </button>
                  ))}
                </details>
              )}
            </div>
          )}
          <Table
            empty="Adaugă un furnizor și o ofertă pentru a comanda."
            cols={[
              'Furnizor',
              'Preț unitar',
              'Total',
              ...(stage === 'approved' ? ['Buget după comandă'] : []),
              '',
            ]}
            rows={quotes.map((q) => [
              supplier(q.supplier_id),
              money(q.price),
              <div>
                {money(lineBani(p.quantity, q.price) / 100)}
                {benchmark !== null && (
                  <PriceDifference delta={lineBani(p.quantity, q.price) - benchmark} />
                )}
              </div>,
              ...(stage === 'approved'
                ? [<OrderImpact budget={budget} amount={lineBani(p.quantity, q.price)} />]
                : []),
              q === chosen ? (
                <Tag>Selectată</Tag>
              ) : write && stage === 'approved' ? (
                <button
                  className="link"
                  onClick={() =>
                    open({
                      title: 'Confirmă comanda',
                      body: (
                        <>
                          <p>
                            {supplier(q.supplier_id)} · {money(lineBani(p.quantity, q.price) / 100)}
                            . Comanda se înregistrează intern.
                          </p>
                          <p>
                            Buget după comandă ·{' '}
                            <OrderImpact budget={budget} amount={lineBani(p.quantity, q.price)} />
                          </p>
                        </>
                      ),
                      submit: 'Comandă',
                      action: () => advance('ordered', { quote_id: q.id }),
                    })
                  }
                >
                  Selectează oferta
                </button>
              ) : null,
            ])}
          />
        </Panel>
      )}
      <Panel title="Istoric">
        <Table
          cols={['Data', 'Etapă', 'Consum cumulat']}
          rows={d.purchase_history
            .filter((h) => h.purchase_id === p.id)
            .map((h) => [
              new Date(h.created_at).toLocaleString('ro-RO'),
              statuses[h.snapshot.status],
              fmt(h.snapshot.consumed) + ' ' + p.unit,
            ])}
        />
      </Panel>
    </>
  )
}
function PriceDifference({ delta }: { delta: number }) {
  if (!delta) return <small>La nivelul mediei</small>
  return (
    <small className={delta > 0 ? 'bad' : 'balance'}>
      {money(Math.abs(delta) / 100)} {delta > 0 ? 'peste medie' : 'sub medie'}
    </small>
  )
}
export function Stock({ d, open, site, write, save }: Context) {
  return (
    <Panel title="Stocuri pe șantier">
      <Table
        empty="Stocul se actualizează la recepția comenzilor."
        cols={['Material', 'Șantier', 'Recepționat', 'Consumat', 'Disponibil', '']}
        rows={d.purchases
          .filter((p) => p.received)
          .map((p) => {
            const stock = Math.round((p.received! - p.consumed) * 1000) / 1000
            return [
              p.name,
              site(p.project_id),
              fmt(p.received!),
              fmt(p.consumed),
              fmt(stock) + ' ' + p.unit,
              write && stock > 0 ? (
                <button
                  className="link"
                  onClick={() =>
                    open({
                      title: 'Consum · ' + p.name,
                      fields: [
                        num('used', 'Consum (' + p.unit + ')', undefined, 0.001, 0.001, stock),
                      ],
                      action: (v) =>
                        save(
                          'purchases',
                          { consumed: Math.round((p.consumed + +v.used) * 1000) / 1000 },
                          p.id,
                        ),
                    })
                  }
                >
                  Înregistrează consum
                </button>
              ) : null,
            ]
          })}
      />
    </Panel>
  )
}
