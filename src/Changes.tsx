import { money, type Tables } from './model'
import { Add, Panel, Table, Tag, num, text, type Context } from './ui'
const labels = {
  proposed: 'Propusă',
  accepted: 'Aprobată',
  done: 'De facturat',
  billed: 'Facturată',
  declined: 'Respinsă',
}
export function Changes({ c, id }: { c: Context; id: string }) {
  const { d, write, save, open } = c
  const items = d.changes.filter((r) => r.project_id === id)
  function next(r: Tables['changes']) {
    const update = (patch: Partial<Tables['changes']>) => save('changes', patch, r.id)
    switch (r.status) {
      case 'proposed':
        return (
          <div className="actions">
            <button
              className="link"
              onClick={() =>
                open({
                  title: 'Înregistrează aprobarea',
                  body: <p>Confirmă aprobarea deja obținută de la beneficiar.</p>,
                  fields: [text('approval', 'Referință aprobare / act adițional')],
                  action: (v) => update({ status: 'accepted', approval: v.approval }),
                })
              }
            >
              Aprobare
            </button>
            <button
              className="bad"
              onClick={() =>
                open({
                  title: 'Respingi lucrarea?',
                  submit: 'Respinge',
                  action: () => update({ status: 'declined' }),
                })
              }
            >
              Respinge
            </button>
          </div>
        )
      case 'accepted':
        return (
          <button
            className="link"
            onClick={() =>
              open({
                title: 'Confirmi finalizarea?',
                submit: 'Finalizează',
                action: () => update({ status: 'done' }),
              })
            }
          >
            Finalizează
          </button>
        )
      case 'done':
        return (
          <button
            className="link"
            onClick={() =>
              open({
                title: 'Referință factură',
                body: <p>Înregistrează încasarea separat în Financiar după primirea banilor.</p>,
                fields: [text('invoice', 'Număr factură')],
                action: (v) => update({ status: 'billed', invoice: v.invoice }),
              })
            }
          >
            Adaugă referință
          </button>
        )
    }
  }
  return (
    <Panel
      title="Lucrări suplimentare"
      action={
        write && (
          <Add
            label="Lucrare nouă"
            run={() =>
              open({
                title: 'Lucrare suplimentară',
                fields: [text('name', 'Descriere'), num('amount', 'Valoare (lei)')],
                action: (v) => save('changes', { project_id: id, name: v.name, amount: +v.amount }),
              })
            }
          />
        )
      }
    >
      <Table
        empty="Înregistrează aici lucrările din afara contractului inițial. După aprobare, valoarea lor intră în prognoza de profit."
        cols={['Lucrare', 'Valoare', 'Stare', 'Aprobare', 'Factură', '']}
        rows={items.map((r) => [
          r.name,
          money(r.amount),
          <Tag tone={r.status === 'declined' ? 'red' : r.status === 'done' ? 'orange' : 'blue'}>
            {labels[r.status]}
          </Tag>,
          r.approval || '—',
          r.invoice || '—',
          write && next(r),
        ])}
      />
    </Panel>
  )
}
