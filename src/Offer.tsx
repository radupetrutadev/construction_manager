import { amounts, states, offerDay, type Offer } from './commercial'
import { shortDate, money, fmt, lineBani } from './model'
import { Table } from './ui'
import { client } from './store'

export async function estimateAction(
  e: Offer,
  operation: string,
  payload: Record<string, string> = {},
) {
  const { data, error } = await client().rpc('estimate_action', {
    estimate_id: e.id,
    expected: e.version,
    operation,
    payload,
  })
  if (error) throw error
  return data as string
}

export function OfferSheet({ offer: e, company }: { offer: Offer; company: string }) {
  const { net, tax, gross } = amounts(e.items, e.vat)
  return (
    <article className="card offer-sheet">
      <div className="offer-head">
        <div>
          <strong>{company}</strong>
          <h2>Ofertă {e.code}</h2>
          <span>
            {states[e.status]}
            {e.decided_at && ' · ' + shortDate(offerDay(new Date(e.decided_at)))}
          </span>
        </div>
        <div>
          {e.issued_on && <div>Emisă la {shortDate(e.issued_on)}</div>}Valabilă până la{' '}
          {shortDate(e.valid_until)}
        </div>
      </div>
      <div className="offer-head">
        <div>
          <small>Beneficiar</small>
          <strong>{e.customer}</strong>
        </div>
        <div>
          <small>Lucrare</small>
          <strong>{e.name}</strong>
          <div>{e.location}</div>
        </div>
      </div>
      <Table
        cols={['Lucrare / material', 'U.M.', 'Cantitate', 'Preț unitar', 'Valoare netă']}
        rows={e.items.map((i) => [
          i.name,
          i.unit,
          fmt(i.quantity),
          money(i.price),
          money(lineBani(i.quantity, i.price) / 100),
        ])}
      />
      <div className="offer-total">
        <div>
          Subtotal <b>{money(net / 100)}</b>
        </div>
        <div>
          TVA ({fmt(e.vat)}%) <b>{money(tax / 100)}</b>
        </div>
        <div>
          Total <b>{money(gross / 100)}</b>
        </div>
      </div>
      {e.notes && <div className="pad task-copy">{e.notes}</div>}
    </article>
  )
}
