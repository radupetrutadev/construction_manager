import { useState } from 'react'
import { Printer, Trash2, Plus } from 'lucide-react'
import { date, shortDate, money, lineBani, type Estimate } from './model'
import { day, text, Panel, Add, Tag, Table, type Context } from './ui'
import { amounts, estimateCost, states, offerDay } from './commercial'
import { OfferSheet, estimateAction } from './Offer'
import { Sharing } from './Sharing'
import { Workflow } from './Guide'
import { friendly } from './store'

const blank = () => ({ name: '', unit: '', quantity: '1', cost: '', price: '' })
function Editor({ c, source, copy }: { c: Context; source?: Estimate; copy: boolean }) {
  const original = copy ? undefined : source
  const [lines, setLines] = useState(
    () =>
      source?.items.map((i) => ({
        ...i,
        quantity: String(i.quantity),
        cost: String(i.cost),
        price: String(i.price),
      })) || [blank()],
  )
  const [vat, setVat] = useState(String(source?.vat ?? ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const items = lines.map((l) => ({
    name: l.name.trim(),
    unit: l.unit.trim(),
    quantity: +l.quantity,
    cost: +l.cost,
    price: +l.price,
  }))
  const { net, gross } = amounts(items, +vat)
  const cost = estimateCost(items)
  const back = () => c.go('estimates', source?.id)
  return (
    <form
      className="estimate-editor"
      onSubmit={async (ev) => {
        ev.preventDefault()
        const data = new FormData(ev.currentTarget)
        const value = (key: string) => String(data.get(key) || '').trim()
        if (!net || !cost)
          return setError('Completează atât costurile cât și prețurile de vânzare.')
        setBusy(true)
        try {
          await c.save(
            'estimates',
            {
              code: value('code'),
              customer: value('customer'),
              name: value('name'),
              location: value('location'),
              valid_until: value('valid_until'),
              vat: +vat,
              notes: value('notes'),
              items,
            },
            original?.id,
          )
          c.go('estimates', original?.id)
        } catch (err) {
          setError(friendly(err))
          setBusy(false)
        }
      }}
    >
      <Panel title={original ? 'Modifică devizul' : copy ? 'Copiază devizul' : 'Deviz nou'}>
        <div className="pad">
          <div className="task-pair">
            <label>
              Număr ofertă
              <input
                required
                name="code"
                pattern=".*\S.*"
                maxLength={60}
                placeholder="DEV-001"
                defaultValue={original?.code}
              />
            </label>
            <label>
              Client
              <input
                required
                name="customer"
                pattern=".*\S.*"
                maxLength={160}
                defaultValue={source?.customer}
              />
            </label>
            <label>
              Lucrare
              <input
                required
                name="name"
                pattern=".*\S.*"
                maxLength={160}
                defaultValue={source?.name}
              />
            </label>
            <label>
              Locație
              <input
                required
                name="location"
                pattern=".*\S.*"
                maxLength={160}
                defaultValue={source?.location}
              />
            </label>
            <label>
              Valabilă până la
              <input
                type="date"
                name="valid_until"
                required
                defaultValue={original?.valid_until || date(30)}
              />
            </label>
            <label>
              TVA (%)
              <input
                type="number"
                required
                min={0}
                max={100}
                step=".01"
                value={vat}
                onChange={(ev) => setVat(ev.target.value)}
              />
            </label>
          </div>
        </div>
      </Panel>
      <Panel title="Poziții · lei fără TVA">
        <div className="pad">
          <p>Costul unitar rămâne intern. Clientul vede prețul de vânzare.</p>
          {lines.map((l, i) => {
            const change = (key: keyof typeof l, value: string) =>
              setLines(lines.map((x, j) => (i === j ? { ...l, [key]: value } : x)))
            return (
              <div key={i} className="estimate-line">
                <label>
                  Lucrare / material
                  <input
                    required
                    pattern=".*\S.*"
                    maxLength={160}
                    value={l.name}
                    onChange={(ev) => change('name', ev.target.value)}
                  />
                </label>
                <label>
                  U.M.
                  <input
                    required
                    pattern=".*\S.*"
                    maxLength={20}
                    value={l.unit}
                    onChange={(ev) => change('unit', ev.target.value)}
                  />
                </label>
                {(['quantity', 'cost', 'price'] as const).map((key) => (
                  <label key={key}>
                    {{ quantity: 'Cantitate', cost: 'Cost unitar', price: 'Preț unitar' }[key]}
                    <input
                      type="number"
                      required
                      min={key === 'quantity' ? 0.001 : 0}
                      max={999999}
                      step={key === 'quantity' ? 0.001 : 0.01}
                      value={l[key]}
                      onChange={(ev) => change(key, ev.target.value)}
                    />
                  </label>
                ))}
                <strong>{money(lineBani(+l.quantity, +l.price) / 100)}</strong>
                <button
                  type="button"
                  className="icon"
                  aria-label={'Șterge poziția ' + (i + 1)}
                  disabled={lines.length === 1}
                  onClick={() => setLines(lines.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </button>
              </div>
            )
          })}
          <button
            type="button"
            className="secondary"
            disabled={lines.length >= 100}
            onClick={() => setLines([...lines, blank()])}
          >
            <Plus />
            Adaugă poziție
          </button>
        </div>
        <div className="pad">
          <label>
            Condiții și observații pentru client
            <textarea name="notes" maxLength={4000} rows={3} defaultValue={source?.notes} />
          </label>
        </div>
      </Panel>
      <div className="card pad budget-summary">
        <div>
          <small>Cost intern</small>
          <strong>{money(cost / 100)}</strong>
        </div>
        <div>
          <small>Ofertă netă</small>
          <strong>{money(net / 100)}</strong>
        </div>
        <div>
          <small>Profit estimat</small>
          <strong className={cost > net ? 'bad' : ''}>{money((net - cost) / 100)}</strong>
        </div>
        <div>
          <small>Total cu TVA</small>
          <strong>{money(gross / 100)}</strong>
        </div>
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="actions">
        <button disabled={busy} className="primary">
          Salvează ciorna
        </button>
        <button type="button" className="secondary" onClick={back} disabled={busy}>
          Anulează
        </button>
      </div>
    </form>
  )
}

function Details({ c, e }: { c: Context; e: Estimate }) {
  const run = (operation: string, title: string, body: string) => {
    c.open({
      title,
      body: <p>{body}</p>,
      submit: title,
      fields:
        operation === 'convert'
          ? [text('lead', 'Responsabil'), day('deadline', 'Termen', date(90))]
          : operation === 'issue'
            ? []
            : [text('reference', 'Referința deciziei (e-mail, document)')],
      action: async (values) => {
        const id = await estimateAction(e, operation, values)
        await c.refresh()
        if (operation === 'convert') c.go('projects', id + '/finance')
      },
    })
  }
  const cost = estimateCost(e.items),
    profit = amounts(e.items, e.vat).net - cost
  const expired = e.status === 'issued' && e.valid_until < offerDay()
  return (
    <>
      <button className="link" onClick={() => c.go('estimates')}>
        ← Toate devizele
      </button>
      <Workflow
        steps={[
          'Ciornă',
          'Ofertă emisă',
          e.status === 'declined' ? 'Refuz' : 'Acceptare',
          ...(e.status === 'declined' ? [] : ['Șantier']),
        ]}
        active={e.project_id ? 3 : e.status === 'draft' ? 0 : e.status === 'issued' ? 1 : 2}
        finished={!!e.project_id}
        hint={
          e.project_id
            ? 'Oferta a fost transformată în șantier. Urmărește acolo costurile și progresul.'
            : e.status === 'declined'
              ? 'Oferta a fost refuzată. O copie poate fi folosită pentru o nouă propunere.'
              : expired
                ? 'Oferta a expirat. Creează o copie pentru a propune o nouă perioadă de valabilitate.'
                : e.status === 'accepted'
                  ? 'Oferta este acceptată. La crearea șantierului, costul devine buget, iar prețul fără TVA devine valoarea contractului.'
                  : e.status === 'draft'
                    ? 'Verifică oferta înainte de emitere. După emitere nu mai poți schimba prețurile.'
                    : 'Trimite PDF-ul sau acordă acces în portal. Înregistrează manual doar un răspuns primit în afara portalului.'
        }
      />
      <div className="actions">
        <button className="secondary" onClick={() => window.print()}>
          <Printer />
          Tipărește / PDF
        </button>
        {c.write && (
          <>
            {e.status === 'draft' && (
              <>
                <button className="secondary" onClick={() => c.go('estimates', 'edit-' + e.id)}>
                  Modifică
                </button>
                <button
                  className="primary"
                  onClick={() =>
                    run(
                      'issue',
                      'Emite oferta',
                      'După emitere, oferta nu mai poate fi modificată. Poți crea o copie pentru o revizie. Accesul clientului se acordă separat.',
                    )
                  }
                >
                  Emite oferta
                </button>
              </>
            )}
            {e.status === 'issued' && (
              <>
                {!expired && (
                  <button
                    className="primary"
                    onClick={() =>
                      run(
                        'accept',
                        'Înregistrează acceptarea',
                        'Confirmă acceptarea primită de la client în afara portalului.',
                      )
                    }
                  >
                    Înregistrează acceptarea
                  </button>
                )}
                <button
                  className="secondary"
                  onClick={() =>
                    run(
                      'decline',
                      'Înregistrează refuzul',
                      'Confirmă refuzul primit de la client în afara portalului.',
                    )
                  }
                >
                  Înregistrează refuzul
                </button>
              </>
            )}
            {e.status === 'accepted' && !e.project_id && (
              <button
                className="primary"
                onClick={() =>
                  run(
                    'convert',
                    'Creează șantier',
                    'Costurile devin bugetul șantierului. Valoarea netă devine valoarea contractului. Accesul clientului se configurează separat.',
                  )
                }
              >
                Creează șantier
              </button>
            )}
            <button className="secondary" onClick={() => c.go('estimates', 'copy-' + e.id)}>
              Copiază devizul
            </button>
          </>
        )}
        {e.project_id && (
          <button className="link" onClick={() => c.go('projects', e.project_id!)}>
            Vezi șantierul
          </button>
        )}
      </div>
      <div className="card pad actions">
        <Tag tone={profit < 0 ? 'red' : 'blue'}>Intern</Tag> Cost {money(cost / 100)} · Profit
        estimat {money(profit / 100)}
        {e.decision_ref && <span>Decizie · {e.decision_ref}</span>}
        {expired && <Tag tone="red">Ofertă expirată</Tag>}
      </div>
      <OfferSheet offer={e} company={c.companyName} />
      {c.admin && e.status !== 'draft' && <Sharing c={c} row={e} />}
    </>
  )
}
export function Estimates({ c }: { c: Context }) {
  const [status, filter] = useState('')
  const [query, search] = useState('')
  const edit = c.arg.startsWith('edit-'),
    copy = c.arg.startsWith('copy-')
  const selected = c.d.estimates.find((e) => e.id === (edit || copy ? c.arg.slice(5) : c.arg))
  if (c.write && (c.arg === 'new' || (selected && (copy || (edit && selected.status === 'draft')))))
    return <Editor c={c} source={selected} copy={copy} />
  if (selected) return <Details c={c} e={selected} />
  const rows = c.d.estimates.filter(
    (e) =>
      (!status || e.status === status) &&
      [e.code, e.name, e.customer].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <Panel
      title="Devize și oferte"
      action={c.write && <Add label="Deviz nou" run={() => c.go('estimates', 'new')} />}
    >
      <div className="pad actions">
        <input
          className="estimate-search"
          type="search"
          aria-label="Caută devize"
          placeholder="Număr, lucrare sau client"
          value={query}
          onChange={(ev) => search(ev.target.value)}
        />
        <select aria-label="Stare ofertă" value={status} onChange={(ev) => filter(ev.target.value)}>
          <option value="">Toate ofertele</option>
          {Object.entries(states).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <Table
        cols={['Ofertă', 'Client', 'Valabilitate', 'Total cu TVA', 'Stare']}
        rows={rows.map((e) => {
          const expired = e.status === 'issued' && e.valid_until < offerDay()
          return [
            <button className="link" onClick={() => c.go('estimates', e.id)}>
              {e.code} · {e.name}
            </button>,
            e.customer,
            shortDate(e.valid_until),
            money(amounts(e.items, e.vat).gross / 100),
            <Tag
              tone={
                expired || e.status === 'declined'
                  ? 'red'
                  : e.status === 'accepted'
                    ? 'green'
                    : 'blue'
              }
            >
              {expired ? 'Expirată' : states[e.status]}
            </Tag>,
          ]
        })}
        empty={
          c.d.estimates.length
            ? 'Niciun deviz găsit.'
            : 'Pregătește o ofertă pentru client înainte să deschizi șantierul.'
        }
      />
    </Panel>
  )
}
