import { useState, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { date, shortDate, type SiteTask } from './model'
import { taskStart, taskStatus, dayDistance, shiftDay, conflicts } from './planning'
import { Add, Panel, day, type Context } from './ui'
import { editTask } from './SiteTasks'

export function Schedule({ c }: { c: Context }) {
  const today = date()
  const [site, select] = useState(c.arg)
  const [from, jump] = useState(today)
  const [span, zoom] = useState(14)
  const [onlyRisk, filter] = useState(false)
  const drag = useRef<{ id: string; x: number } | null>(null)
  const overlap = conflicts(c.d.site_tasks)
  const days = Array.from({ length: span }, (_, i) => shiftDay(from, i))
  const end = days[span - 1]
  const all = c.d.site_tasks
    .filter(
      (t) =>
        (!site || t.project_id === site) && (!onlyRisk || overlap.has(t.id) || c.risks.get(t.id)),
    )
    .sort((a, b) => taskStart(a).localeCompare(taskStart(b)) || a.name.localeCompare(b.name, 'ro'))
  const visible = all.filter((t) => taskStart(t) <= end && t.deadline >= from)
  const editable = (t: SiteTask) => c.write && (t.status === 'open' || t.status === 'working')
  const show = (t: SiteTask, delta = 0) => {
    if (!editable(t)) return c.go('tasks', t.id)
    const clash = overlap.get(t.id)
    c.open({
      title: 'Replanifică sarcina',
      body: (
        <>
          <p>
            {t.name} · {t.assignee} · {taskStatus[t.status]}
          </p>
          {clash && (
            <p className="bad">
              Suprapunere cu {clash.name} · {c.site(clash.project_id)}
            </p>
          )}
          {c.risks.get(t.id) && <p className="bad">{c.risks.get(t.id)}</p>}
        </>
      ),
      fields: [
        day('start_day', 'Început', shiftDay(taskStart(t), delta)),
        day('deadline', 'Termen', shiftDay(t.deadline, delta)),
      ],
      action: async (v) => {
        if (v.start_day > v.deadline) throw Error('Începutul trebuie să fie cel târziu la termen.')
        await c.save('site_tasks', { start_day: v.start_day, deadline: v.deadline }, t.id)
        if (v.deadline < from || v.start_day > end) jump(v.start_day)
      },
    })
  }
  return (
    <Panel
      title="Grafic Gantt"
      action={c.write && <Add label="Sarcină nouă" run={() => editTask(c, site)} />}
    >
      <div className="filters gantt-options">
        <select aria-label="Șantier" value={site} onChange={(ev) => select(ev.target.value)}>
          <option value="">Toate șantierele</option>
          {c.d.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label="Interval" value={span} onChange={(ev) => zoom(+ev.target.value)}>
          <option value="14">2 săptămâni</option>
          <option value="28">4 săptămâni</option>
        </select>
        <label className="compact-check">
          <input type="checkbox" checked={onlyRisk} onChange={(ev) => filter(ev.target.checked)} />
          Doar riscuri
        </label>
        <div className="actions">
          <button
            className="icon"
            aria-label="Perioada anterioară"
            onClick={() => jump(shiftDay(from, -span))}
          >
            <ChevronLeft />
          </button>
          <input
            aria-label="Început interval"
            type="date"
            value={from}
            onChange={(ev) => ev.target.value && jump(ev.target.value)}
          />
          <button
            className="icon"
            aria-label="Perioada următoare"
            onClick={() => jump(shiftDay(from, span))}
          >
            <ChevronRight />
          </button>
          <button className="link" onClick={() => jump(today)}>
            Azi
          </button>
        </div>
      </div>
      <div className="gantt-scroll" key={from + span}>
        <div className="gantt" style={{ minWidth: 180 + span * 38 }}>
          <div className="gantt-key">
            <b>
              {visible.length} din {all.length} activități
            </b>
            <small>până la {shortDate(end)}</small>
          </div>
          <div className="gantt-days">
            {days.map((d) => {
              const local = new Date(d + 'T12:00:00')
              return (
                <div
                  key={d}
                  title={shortDate(d)}
                  className={
                    d === today ? 'today' : [6, 0].includes(local.getDay()) ? 'weekend' : ''
                  }
                >
                  <small>{local.toLocaleDateString('ro-RO', { weekday: 'short' })}</small>
                  {local.getDate()}
                </div>
              )
            })}
          </div>
          {visible.map((t) => {
            const x = Math.max(0, dayDistance(from, taskStart(t))),
              width = Math.min(span, dayDistance(from, t.deadline) + 1) - x
            const risk = c.risks.get(t.id),
              clash = overlap.get(t.id)
            const label =
              t.name +
              ' · ' +
              shortDate(taskStart(t)) +
              ' – ' +
              shortDate(t.deadline) +
              ' · ' +
              taskStatus[t.status]
            return (
              <div className="gantt-row" key={t.id}>
                <div className="gantt-key">
                  <button className="link" onClick={() => c.go('tasks', t.id)}>
                    {t.name}
                  </button>
                  <small>
                    {t.assignee} · {c.site(t.project_id)}
                  </small>
                  {clash && <small className="bad">Suprapunere · {clash.name}</small>}
                  {risk && <small className="bad">{risk}</small>}
                </div>
                <div
                  className="gantt-track"
                  style={{ backgroundSize: 100 / span + '% 100%' }}
                  onDragOver={(ev) => {
                    if (drag.current?.id === t.id) ev.preventDefault()
                  }}
                  onDrop={(ev) => {
                    ev.preventDefault()
                    if (drag.current?.id !== t.id) return
                    const delta = Math.round(
                      ((ev.clientX - drag.current.x) * span) / ev.currentTarget.clientWidth,
                    )
                    if (delta) show(t, delta)
                    drag.current = null
                  }}
                >
                  {today >= from && today <= end && (
                    <i
                      style={{
                        left: (dayDistance(from, today) * 100) / span + '%',
                        width: 100 / span + '%',
                      }}
                    />
                  )}
                  <button
                    aria-label={label}
                    title={label}
                    draggable={editable(t)}
                    onDragStart={(ev) => {
                      drag.current = { id: t.id, x: ev.clientX }
                      ev.dataTransfer.setData('text/plain', t.name)
                    }}
                    onDragEnd={() => (drag.current = null)}
                    className={'gantt-bar ' + (risk || clash ? 'warning' : t.status)}
                    style={{ left: (x * 100) / span + '%', width: (width * 100) / span + '%' }}
                    onClick={() => show(t)}
                  >
                    {width >= 3 ? taskStatus[t.status] : ''}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      {!visible.length && (
        <div className="empty">
          {all.length ? (
            <button className="link" onClick={() => jump(taskStart(all[0]))}>
              Mergi la prima activitate
            </button>
          ) : (
            'Nu există activități pentru selecția curentă.'
          )}
        </div>
      )}
      <div className="pad">
        <small>
          Fără dată de început, activitatea apare în ziua termenului. Portocaliu indică riscuri de
          aprovizionare sau suprapuneri pentru același responsabil, inclusiv pe alte șantiere.
        </small>
        {c.write && (
          <small>
            Apasă pe o bară sau trage-o pe orizontală pentru a reprograma o sarcină deschisă ori în
            lucru.
          </small>
        )}
      </div>
    </Panel>
  )
}
