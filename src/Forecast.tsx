import { forecast } from './commercial'
import { fmt, money, type Project } from './model'
import { Panel, Table, Tag, num, type Context } from './ui'

function edit(c: Context, p: Project, locked: boolean) {
  c.open({
    title: 'Prognoză de profit',
    body: (
      <p>
        Folosește valori fără TVA. Include numai costuri viitoare care nu sunt deja în registru sau
        în comenzi. Lasă câmpul gol pentru calcul automat.
      </p>
    ),
    fields: [
      ...(locked
        ? []
        : [
            num(
              'contract',
              'Valoare contract inițial (lei)',
              p.contract_value ?? undefined,
              0.01,
              0.01,
              9999999999999,
            ),
          ]),
      {
        ...num(
          'remaining',
          'Costuri viitoare neangajate (lei)',
          p.remaining_cost ?? undefined,
          0,
          0.01,
          9999999999999,
        ),
        optional: true,
      },
    ],
    action: (v) =>
      c.save(
        'projects',
        {
          ...(!locked && { contract_value: +v.contract }),
          remaining_cost: v.remaining === '' ? null : +v.remaining,
        },
        p.id,
      ),
  })
}
const percent = (n: number) => fmt(Math.round(n * 10) / 10) + '%'
export function Forecast({ c, project: p }: { c: Context; project: Project }) {
  const quote = c.d.estimates.find((e) => e.project_id === p.id)
  const b = c.budgets.get(p.id)!
  const f = forecast(p, b, c.d.changes)
  return (
    <Panel
      title="Profit la finalizare"
      action={
        <div className="actions">
          {quote && (
            <button className="link" onClick={() => c.go('estimates', quote.id)}>
              Deviz {quote.code}
            </button>
          )}
          {c.write && (
            <button className="secondary" onClick={() => edit(c, p, !!quote)}>
              Editează prognoza
            </button>
          )}
        </div>
      }
    >
      <div className="pad">
        {f ? (
          <>
            <div className="budget-summary">
              <div>
                <small>Venit contractual</small>
                <strong>{money(f.revenue / 100)}</strong>
              </div>
              <div>
                <small>Cost final estimat</small>
                <strong>{money(f.cost / 100)}</strong>
              </div>
              <div>
                <small>Profit estimat</small>
                <strong className={f.profit < 0 ? 'bad' : ''}>{money(f.profit / 100)}</strong>
              </div>
              <div>
                <small>Marjă</small>
                <strong className={f.profit < 0 ? 'bad' : ''}>{percent(f.margin)}</strong>
              </div>
            </div>
            {f.profit < 0 && (
              <p className="budget-warning">
                Pierdere estimată de {money(-f.profit / 100)}. Verifică lucrările suplimentare și
                costurile rămase.
              </p>
            )}
            <p>
              Contract {money(p.contract_value!)} + lucrări suplimentare aprobate{' '}
              {money(f.extra / 100)}. Costuri înregistrate și angajate {money(f.known / 100)} +
              costuri viitoare {money(f.remaining / 100)}.
            </p>
            <small>
              {p.remaining_cost != null
                ? 'Estimare manuală. Revizuiește costurile viitoare după fiecare comandă sau cheltuială nouă.'
                : p.progress === 100
                  ? 'Estimare automată la 100% progres. Sunt incluse doar costurile înregistrate și angajate.'
                  : 'Estimare automată. Folosim maximul dintre buget, costurile deja înregistrate și angajate și cheltuielile extrapolate după progres (dacă există progres).'}
            </small>
          </>
        ) : b.missingPrice ? (
          'Lipsesc prețuri pentru comenzile angajate.'
        ) : (
          'Completează valoarea inițială a contractului fără TVA pentru a estima profitul.'
        )}
      </div>
    </Panel>
  )
}
export function ProfitOverview({ c, site }: { c: Context; site: string }) {
  const rows = c.d.projects
    .filter((p) => !site || p.id === site)
    .map((p) => ({ p, f: forecast(p, c.budgets.get(p.id)!, c.d.changes) }))
  rows.sort((a, b) => (a.f?.margin ?? Infinity) - (b.f?.margin ?? Infinity))
  return (
    <Panel title="Profitabilitate estimată">
      <Table
        cols={['Șantier', 'Venit contractual', 'Cost final', 'Profit', 'Marjă']}
        rows={rows.map(({ p, f }) => [
          <button className="link" onClick={() => c.go('projects', p.id + '/finance')}>
            {p.name}
          </button>,
          f
            ? money(f.revenue / 100)
            : p.contract_value == null
              ? 'Lipsește contractul'
              : 'Lipsesc prețuri',
          f ? money(f.cost / 100) : '—',
          f ? money(f.profit / 100) : '—',
          f ? <Tag tone={f.profit < 0 ? 'red' : 'green'}>{percent(f.margin)}</Tag> : '—',
        ])}
      />
    </Panel>
  )
}
