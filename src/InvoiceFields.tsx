import { useState, useRef } from 'react'
import { date, fmt, money, type Purchase } from './model'
import { extractInvoice } from './invoice'
import { friendly } from './store'

export function InvoiceFields({ purchase: p, price }: { purchase: Purchase; price?: number }) {
  const [parsed, set] = useState<Awaited<ReturnType<typeof extractInvoice>>>()
  const [index, select] = useState('')
  const [error, say] = useState('')
  const [busy, wait] = useState(false)
  const version = useRef(0)
  const line = index !== '' ? parsed?.lines[+index] : undefined
  async function read(file?: File) {
    const revision = ++version.current
    set(undefined)
    select('')
    say('')
    wait(!!file)
    if (!file) return
    try {
      const data = await extractInvoice(file)
      if (revision !== version.current) return
      set(data)
      if (data.lines.length === 1) select('0')
    } catch (e) {
      if (revision === version.current) say(friendly(e))
    } finally {
      if (revision === version.current) wait(false)
    }
  }
  return (
    <>
      <div className="task-links invoice-import">
        <label>
          Import e-Factura XML (opțional)
          <input
            type="file"
            accept=".xml,application/xml,text/xml"
            disabled={busy}
            onChange={(ev) => {
              void read(ev.target.files?.[0])
              ev.target.value = ''
            }}
          />
        </label>
        <small>
          Procesare locală · UBL în RON · maximum 5 MB. Se salvează doar câmpurile confirmate.
        </small>
        {busy && <span>Se citește factura…</span>}
        {error && <div role="alert">{error}</div>}
        {parsed && (
          <>
            {parsed.supplier && <strong>{parsed.supplier}</strong>}
            <label>
              Poziție din factură
              <select required value={index} onChange={(ev) => select(ev.target.value)}>
                <option value="" disabled>
                  Alege poziția pentru {p.name}
                </option>
                {parsed.lines.map((l, i) => (
                  <option key={i} value={i} disabled={l.price == null}>
                    {i + 1}. {l.name} ·{' '}
                    {l.price == null
                      ? 'Incompatibilă'
                      : fmt(l.quantity) + ' ' + l.unit + ' · ' + money(l.net)}
                  </option>
                ))}
              </select>
            </label>
            {line && (
              <small>
                Verifică {line.name} ({line.unit}) pentru {p.name} ({p.unit}). Prețul net include
                ajustările poziției. Nu se convertesc unitățile.
              </small>
            )}
            {parsed.adjustments && (
              <span className="bad">
                Verifică separat reducerile și taxele aplicate la nivelul facturii.
              </span>
            )}
            <button type="button" className="link" onClick={() => void read()}>
              Renunță la import
            </button>
          </>
        )}
      </div>
      <div className="invoice-values" key={version.current + '-' + index}>
        <label>
          Număr factură
          <input
            name="invoice"
            pattern=".*\S.*"
            maxLength={160}
            required
            defaultValue={parsed?.invoice}
          />
        </label>
        <label>
          Data facturii
          <input
            type="date"
            name="billed_date"
            required
            defaultValue={parsed?.billed_date || date()}
          />
        </label>
        <label>
          Cantitate facturată
          <input
            type="number"
            step=".001"
            min=".001"
            max="999999999"
            required
            name="billed_qty"
            defaultValue={line?.quantity ?? p.received}
          />
        </label>
        <label>
          Preț unitar (lei)
          <input
            type="number"
            step=".01"
            min=".01"
            max="999999999"
            required
            name="billed_price"
            defaultValue={line?.price ?? price}
          />
        </label>
      </div>
    </>
  )
}
