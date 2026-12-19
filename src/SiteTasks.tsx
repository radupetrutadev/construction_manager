import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, ChevronRight, Download, Printer } from 'lucide-react'
import { date, shortDate, statuses, type Member, type SiteTask, type TaskEvent } from './model'
import { byDeadline, taskKind, taskPriority, taskStatus, taskTone } from './planning'
import { download, friendly, taskHistory } from './store'
import { Add, Export, More, Panel, Table, Tag, info, type Context } from './ui'
import { Workflow } from './Guide'

function TaskFields({ c, site, task }: { c: Context; site: string; task?: SiteTask }) {
  const [project, select] = useState(site)
  const { d } = c
  const staff = new Set([
    ...d.people.map((p) => p.name),
    ...d.projects.map((p) => p.lead),
    ...d.site_tasks.map((t) => t.assignee),
  ])
  return (
    <>
      {!task && (
        <label>
          Șantier
          <select
            name="project_id"
            required
            value={project}
            onChange={(e) => select(e.target.value)}
          >
            <option value="" disabled>
              Alege șantierul
            </option>
            {d.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="task-pair">
        <label>
          Tip
          <select name="kind" defaultValue={task?.kind || 'task'}>
            {Object.entries(taskKind).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Prioritate
          <select name="priority" defaultValue={task?.priority || 'normal'}>
            {Object.entries(taskPriority).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Ce trebuie făcut?
        <input name="name" required maxLength={160} defaultValue={task?.name} />
      </label>
      <label>
        Responsabil sau echipă
        <input
          name="assignee"
          required
          list="staff"
          maxLength={160}
          defaultValue={task?.assignee}
        />
        <datalist id="staff">
          {[...staff].map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
      <div className="task-pair">
        <label>
          Zonă / etaj
          <input name="area" maxLength={160} defaultValue={task?.area} />
        </label>
      </div>
      <div className="task-pair">
        <label>
          Început (opțional)
          <input type="date" name="start_day" defaultValue={task?.start_day || ''} />
        </label>
        <label>
          Termen
          <input type="date" name="deadline" required defaultValue={task?.deadline || date(1)} />
        </label>
      </div>
      <label>
        Detalii
        <textarea name="details" rows={2} maxLength={4000} defaultValue={task?.details} />
      </label>
      <div className="task-links" key={project}>
        <label>
          Material necesar
          <select name="purchase_id" defaultValue={task?.purchase_id || ''}>
            <option value="">Fără cerere asociată</option>
            {d.purchases
              .filter((p) => p.project_id === project)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {shortDate(p.needed)} · {statuses[p.status]}
                </option>
              ))}
          </select>
        </label>
        <label>
          Fotografie sau document
          <select name="document_id" defaultValue={task?.document_id || ''}>
            <option value="">Fără document asociat</option>
            {d.documents
              .filter((doc) => doc.project_id === project)
              .map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} · {shortDate(doc.created_at)}
                </option>
              ))}
          </select>
        </label>
        <small>
          Poți asocia o cerere din Aprovizionare sau un fișier din Documente de pe același șantier.
        </small>
      </div>
    </>
  )
}

export function editTask(c: Context, site = '', task?: SiteTask, onCreate?: () => void) {
  if (!c.d.projects.length) {
    c.open({
      title: 'Șantier necesar',
      body: (
        <button className="primary" onClick={() => c.create('projects')}>
          Adaugă primul șantier
        </button>
      ),
    })
    return
  }
  c.open({
    title: task ? 'Modifică sarcina' : 'Sarcină nouă',
    form: (
      <TaskFields
        c={c}
        task={task}
        site={task?.project_id || site || (c.d.projects.length === 1 ? c.d.projects[0].id : '')}
      />
    ),
    action: async (v) => {
      if (!v.name || !v.assignee) throw Error('Completează denumirea și responsabilul.')
      if (v.start_day > v.deadline) throw Error('Începutul trebuie să fie cel târziu la termen.')
      await c.save(
        'site_tasks',
        {
          ...(!task && { project_id: v.project_id }),
          kind: v.kind === 'defect' ? 'defect' : 'task',
          priority: v.priority === 'urgent' ? 'urgent' : 'normal',
          name: v.name,
          area: v.area,
          assignee: v.assignee,
          deadline: v.deadline,
          start_day: v.start_day || null,
          details: v.details,
          purchase_id: v.purchase_id || null,
          document_id: v.document_id || null,
        },
        task?.id,
      )
      onCreate?.()
    },
  })
}

function Evidence({ c, id }: { c: Context; id: string }) {
  const file = c.d.documents.find((doc) => doc.id === id)
  if (!file) return <>Fișier indisponibil</>
  return (
    <button
      className="link"
      onClick={() =>
        download(file).catch((e) =>
          c.open({ title: 'Descărcare eșuată', body: <p>{friendly(e)}</p> }),
        )
      }
    >
      <Download />
      {file.name}
    </button>
  )
}

function History({ c, task, team }: { c: Context; task: SiteTask; team: Member[] }) {
  const [events, set] = useState<TaskEvent[]>()
  const [error, fail] = useState('')
  useEffect(() => {
    let active = true
    taskHistory(task)
      .then((rows) => {
        if (active) set(rows)
      })
      .catch((e) => {
        if (active) fail(friendly(e))
      })
    return () => {
      active = false
    }
  }, [task])
  return (
    <Panel title="Istoric">
      <div className="pad">
        {error || (!events && 'Se încarcă…')}
        {events && events[0]?.version > task.version && (
          <p role="alert">Datele s-au modificat. Reîncarcă pagina.</p>
        )}
        {events?.map(({ snapshot: item, created_at, actor, version }, index) => {
          const previous = events[index + 1]?.snapshot
          const action =
            version === 0
              ? 'Creată'
              : previous?.status === item.status
                ? 'Modificată'
                : item.status === 'working' && previous && previous.status !== 'open'
                  ? 'Redeschisă'
                  : taskStatus[item.status]
          return (
            <details className="task-event" key={version} open={index === 0}>
              <summary>
                {action} · {new Date(created_at).toLocaleString('ro-RO')}
                <small>{team.find((m) => m.user_id === actor)?.email || 'Fost membru'}</small>
              </summary>
              {item.note && <p>{item.note}</p>}
              <div>
                {item.name} · {item.assignee} ·{' '}
                {item.start_day && shortDate(item.start_day) + ' – '}
                {shortDate(item.deadline)} · {taskPriority[item.priority]}
              </div>
              {item.area && <div>{item.area}</div>}
              {item.details && <div>{item.details}</div>}
              {item.purchase_id && (
                <div>{c.d.purchases.find((p) => p.id === item.purchase_id)?.name}</div>
              )}
              {item.document_id && <Evidence c={c} id={item.document_id} />}
            </details>
          )
        })}
        {events?.length === 100 && <small>Ultimele 100 de modificări</small>}
      </div>
    </Panel>
  )
}

function TaskDetails({ c, task, team }: { c: Context; task: SiteTask; team: Member[] }) {
  const { status, project_id: site } = task
  const p = c.d.purchases.find((row) => row.id === task.purchase_id)
  const risk = c.risks.get(task.id)
  const step = (next: SiteTask['status'], title: string, label?: string) =>
    c.open({
      title,
      submit: title,
      body: <p>{task.name}</p>,
      fields: label ? [{ key: 'note', label, type: 'textarea' }] : [],
      action: (v) => c.save('site_tasks', { status: next, note: v.note || '' }, task.id),
    })
  return (
    <>
      <button className="link" onClick={() => c.go('tasks')}>
        <ArrowLeft />
        Lista de sarcini
      </button>
      <Panel title={task.name} action={<Tag tone={taskTone[status]}>{taskStatus[status]}</Tag>}>
        <Workflow
          steps={['De făcut', 'În lucru', 'Verificare', 'Închidere']}
          active={['open', 'working', 'review', 'closed'].indexOf(status)}
          finished={status === 'closed'}
          hint={
            {
              open: 'Verifică responsabilul, termenul și materialele înainte de începerea lucrării.',
              working: 'La finalul lucrării adaugă o notă și trimite sarcina la verificare.',
              review:
                'Verifică rezultatul. Închide sarcina sau redeschide-o cu indicații pentru echipă.',
              closed:
                'Lucrarea a fost verificată. Istoricul păstrează modificările și notele echipei.',
            }[status]
          }
        />
        {info([
          [
            'Șantier',
            <button className="link" onClick={() => c.go('projects', site)}>
              {c.site(site)}
            </button>,
          ],
          ['Tip', taskKind[task.kind]],
          ['Zonă', task.area || '—'],
          ['Responsabil', task.assignee],
          ['Început', task.start_day ? shortDate(task.start_day) : '—'],
          [
            'Termen',
            <span className={status !== 'closed' && task.deadline < date() ? 'bad' : ''}>
              {shortDate(task.deadline)}
            </span>,
          ],
          ['Prioritate', taskPriority[task.priority]],
          [
            'Material',
            p ? (
              <button className="link" onClick={() => c.go('purchases', p.id)}>
                {p.name} · {statuses[p.status]}
              </button>
            ) : (
              '—'
            ),
          ],
          ['Fișier', task.document_id ? <Evidence c={c} id={task.document_id} /> : '—'],
        ])}
        {task.details && <div className="pad task-copy">{task.details}</div>}
        {risk && (
          <div className="notice">
            {risk} · {p?.name}
          </div>
        )}
        {c.write && (
          <div className="pad actions">
            {(status === 'open' || status === 'working') && (
              <button className="secondary" onClick={() => editTask(c, site, task)}>
                Modifică sarcina
              </button>
            )}
            {status === 'open' && (
              <button className="primary" onClick={() => step('working', 'Începe lucrul')}>
                Începe lucrul
              </button>
            )}
            {status === 'working' && (
              <button
                className="primary"
                onClick={() => step('review', 'Trimite la verificare', 'Ce ai realizat?')}
              >
                Trimite la verificare
              </button>
            )}
            {(status === 'review' || status === 'closed') && (
              <button
                className="secondary"
                onClick={() => step('working', 'Redeschide', 'Ce trebuie refăcut?')}
              >
                Redeschide
              </button>
            )}
            {status === 'review' && (
              <button className="primary" onClick={() => step('closed', 'Verifică și închide')}>
                Verifică și închide
              </button>
            )}
          </div>
        )}
      </Panel>
      <History key={task.id + task.version} c={c} task={task} team={team} />
    </>
  )
}

function TaskList({ c, list }: { c: Context; list: SiteTask[] }) {
  return (
    <Table
      cols={['Activitate', 'Responsabil', 'Termen', 'Stare', 'Materiale']}
      empty={
        c.d.site_tasks.length
          ? 'Nu există sarcini pentru selecția curentă.'
          : 'Aici apar activitățile și remedierile, împreună cu responsabilul și termenul.'
      }
      rows={list.map((t) => [
        <div className="task-title">
          <button className="plain" onClick={() => c.go('tasks', t.id)}>
            {t.name}
            <ChevronRight />
          </button>
          <small>
            {[taskKind[t.kind], c.site(t.project_id), t.area].filter(Boolean).join(' · ')}
          </small>
        </div>,
        t.assignee,
        <div className={t.deadline < date() && t.status !== 'closed' ? 'bad' : ''}>
          {shortDate(t.deadline)}
          {t.priority === 'urgent' && <small className="bad">Urgentă</small>}
        </div>,
        <Tag tone={taskTone[t.status]}>{taskStatus[t.status]}</Tag>,
        c.risks.get(t.id) ? (
          <button className="risk" onClick={() => c.go('purchases', t.purchase_id!)}>
            <AlertTriangle />
            {c.risks.get(t.id)}
          </button>
        ) : t.purchase_id ? (
          <button className="link" onClick={() => c.go('purchases', t.purchase_id!)}>
            Vezi cererea
          </button>
        ) : (
          '—'
        ),
      ])}
    />
  )
}

export function ProjectTasks({ c, site }: { c: Context; site: string }) {
  const pending = c.d.site_tasks
    .filter((t) => t.project_id === site && t.status !== 'closed')
    .sort(byDeadline)
  return (
    <Panel
      title={'Sarcini deschise · ' + pending.length}
      action={
        <div className="actions">
          <More label="Vezi toate" run={() => c.go('tasks', 'site-' + site)} />
          <More label="Planificare" run={() => c.go('schedule', site)} />
          {c.write && <Add label="Sarcină nouă" run={() => editTask(c, site)} />}
        </div>
      }
    >
      <TaskList c={c} list={pending.slice(0, 5)} />
    </Panel>
  )
}

export function TaskBoard({ c, team }: { c: Context; team: Member[] }) {
  const [site, selectSite] = useState(c.arg.startsWith('site-') ? c.arg.slice(5) : '')
  const [person, assign] = useState('')
  const [kind, setKind] = useState('')
  const [filter, show] = useState('active')
  const task = c.d.site_tasks.find((t) => t.id === c.arg)
  if (task) return <TaskDetails c={c} task={task} team={team} />
  const today = date(),
    week = date(7)
  const base = c.d.site_tasks
    .filter(
      (t) =>
        (!site || site === t.project_id) &&
        (!person || person === t.assignee) &&
        (!kind || kind === t.kind),
    )
    .sort(byDeadline)
  const groups = [
    { id: 'active', label: 'Deschise', rows: base.filter((t) => t.status !== 'closed') },
    {
      id: 'late',
      label: 'Întârziate',
      rows: base.filter((t) => t.status !== 'closed' && t.deadline < today),
    },
    {
      id: 'week',
      label: 'În următoarele 7 zile',
      rows: base.filter((t) => t.status !== 'closed' && t.deadline >= today && t.deadline <= week),
    },
    { id: 'risk', label: 'Risc materiale', rows: base.filter((t) => c.risks.get(t.id)) },
    { id: 'review', label: 'De verificat', rows: base.filter((t) => t.status === 'review') },
    { id: 'closed', label: 'Închise', rows: base.filter((t) => t.status === 'closed') },
  ]
  const { rows, label } = groups.find((g) => g.id === filter)!
  const people = [...new Set(c.d.site_tasks.map((t) => t.assignee))].sort((a, b) =>
    a.localeCompare(b, 'ro'),
  )
  const reset = () => {
    show('active')
    assign('')
    setKind('')
    selectSite('')
  }
  const exportRows = rows.map((t) => [
    c.site(t.project_id),
    t.area,
    t.name,
    taskKind[t.kind],
    t.assignee,
    t.start_day || '',
    t.deadline,
    taskPriority[t.priority],
    taskStatus[t.status],
    c.risks.get(t.id) || '',
    t.details,
  ])
  return (
    <>
      <div className="task-board">
        <Panel
          title="Plan de lucru"
          action={
            <div className="actions">
              <button className="link" onClick={() => c.go('schedule', site)}>
                Vezi în calendar
              </button>
              {rows.length > 0 && (
                <>
                  <button className="secondary" onClick={() => window.print()}>
                    <Printer />
                    Tipărește
                  </button>
                  <Export
                    name={'sarcini-' + today}
                    rows={[
                      [
                        'Șantier',
                        'Zonă',
                        'Activitate',
                        'Tip',
                        'Responsabil',
                        'Început',
                        'Termen',
                        'Prioritate',
                        'Stare',
                        'Risc materiale',
                        'Detalii',
                      ],
                      ...exportRows,
                    ]}
                  />
                </>
              )}
              {c.write && (
                <Add label="Sarcină nouă" run={() => editTask(c, site, undefined, reset)} />
              )}
            </div>
          }
        >
          <div className="filters task-filters">
            <select aria-label="Șantier" value={site} onChange={(e) => selectSite(e.target.value)}>
              <option value="">Toate șantierele</option>
              {c.d.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Responsabil"
              value={person}
              onChange={(e) => assign(e.target.value)}
            >
              <option value="">Toți responsabilii</option>
              {people.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <select
              aria-label="Tip activitate"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="">Toate tipurile</option>
              <option value="task">Sarcini</option>
              <option value="defect">Remedieri</option>
            </select>
            {(person || kind || site || filter !== 'active') && (
              <button className="link" onClick={reset}>
                Resetează
              </button>
            )}
          </div>
          <div className="task-tabs">
            {groups.map((g) => (
              <button key={g.id} aria-pressed={g.id === filter} onClick={() => show(g.id)}>
                {g.label}
                <b>{g.rows.length}</b>
              </button>
            ))}
          </div>
          <TaskList c={c} list={rows} />
        </Panel>
      </div>
      <section className="task-print">
        <h1>Plan de lucru · {label}</h1>
        <p>
          {shortDate(today)} · {site ? c.site(site) : 'Toate șantierele'} ·{' '}
          {person || 'Toți responsabilii'} ·{' '}
          {rows.length === 1 ? '1 activitate' : rows.length + ' activități'}
        </p>
        {rows.map((t) => (
          <article key={t.id}>
            <h2>
              □ {t.name} · {t.start_day && shortDate(t.start_day) + ' – '}
              {shortDate(t.deadline)}
            </h2>
            <p>
              {[
                c.site(t.project_id),
                t.area,
                t.assignee,
                taskStatus[t.status],
                taskPriority[t.priority],
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {t.details && <p>{t.details}</p>}
            {c.risks.get(t.id) && (
              <b>
                {c.risks.get(t.id)} · {c.d.purchases.find((p) => p.id === t.purchase_id)?.name}
              </b>
            )}
          </article>
        ))}
      </section>
    </>
  )
}
