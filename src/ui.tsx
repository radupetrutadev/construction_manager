import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, X, Layers3, FolderOpen, Plus, Download } from 'lucide-react'
import { friendly } from './store'
import {
  date,
  lineBani,
  type Data,
  type Purchase,
  type Project,
  type Key,
  type Tables,
} from './model'
import type { Budget } from './planning'
export const pages = {
  dashboard: 'Panou general',
  projects: 'Șantiere',
  estimates: 'Devize',
  schedule: 'Planificare',
  tasks: 'Sarcini',
  purchases: 'Aprovizionare',
  inventory: 'Gestiune',
  finance: 'Financiar',
  people: 'Personal',
  equipment: 'Utilaje',
  documents: 'Documente',
  reports: 'Rapoarte',
  assistant: 'Asistent',
  settings: 'Setări',
}
export type Page = keyof typeof pages
export type Option = [string, string]
export type Field = {
  key: string
  label: string
  type?: string
  options?: Option[]
  value?: string | number
  min?: number
  max?: number
  step?: number
  optional?: boolean
}
export type FormValues = Record<string, string>
export type Popup = {
  title: string
  body?: ReactNode
  form?: ReactNode
  fields?: Field[]
  submit?: string
  action?: (v: FormValues, file: File) => Promise<void>
}
export type Open = (p: Popup | null) => void
export type Save = <K extends Key>(
  table: K,
  values: Partial<Tables[K]>,
  id?: string,
) => Promise<void>
export type Context = {
  d: Data
  budgets: Map<string, Budget>
  risks: Map<string, string>
  open: Open
  save: Save
  write: boolean
  go: (page: Page, arg?: string) => void
  arg: string
  section: string
  create: (k: string, project?: string) => void
  site: (id: string) => string
  org: string
  admin: boolean
  companyName: string
  refresh: () => Promise<void>
}
export const text = (key: string, label: string, value?: string): Field => ({ key, label, value })
export const num = (
  key: string,
  label: string,
  value?: number,
  min = 0.01,
  step = 0.01,
  max = 999999999,
): Field => ({ key, label, type: 'number', step, min, max, value })
export const day = (key: string, label: string, value = date()): Field => ({
  key,
  label,
  type: 'date',
  value,
})
export const select = (key: string, label: string, options: Option[], value?: string): Field => ({
  key,
  label,
  options,
  value,
})
export const options = (rows: { id: string; name: string }[]): Option[] =>
  rows.map((r) => [r.id, r.name])
export function Logo() {
  return (
    <div className="brand">
      <Layers3 strokeWidth={2.5} />
      Structura
    </div>
  )
}
export function Modal({ popup, close }: { popup: Popup; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={popup.title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close()
      }}
    >
      <div className="dialogbody">
        <header>
          <h2>{popup.title}</h2>
          <button className="icon" aria-label="Închide" disabled={busy} onClick={close}>
            <X />
          </button>
        </header>
        {popup.body}
        {popup.action && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const v = Object.fromEntries([...data].map(([k, val]) => [k, String(val).trim()]))
              setBusy(true)
              setError('')
              try {
                await popup.action!(v, data.get('file') as File)
                close()
              } catch (err) {
                setError(friendly(err))
                setBusy(false)
              }
            }}
          >
            {popup.form}
            {popup.fields?.map((f) => (
              <label key={f.key}>
                {f.label}
                {f.options ? (
                  <select required={!f.optional} name={f.key} defaultValue={f.value || ''}>
                    <option value="" disabled>
                      Alege...
                    </option>
                    {f.options.map(([id, n]) => (
                      <option key={id} value={id}>
                        {n}
                      </option>
                    ))}
                  </select>
                ) : f.type === 'textarea' ? (
                  <textarea
                    name={f.key}
                    defaultValue={f.value}
                    required
                    maxLength={4000}
                    rows={4}
                  />
                ) : (
                  <input
                    required={!f.optional}
                    name={f.key}
                    defaultValue={f.value}
                    type={f.type || 'text'}
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    pattern={f.type ? undefined : '.*\\S.*'}
                    maxLength={160}
                    accept={f.type === 'file' ? 'application/pdf,image/jpeg,image/png' : undefined}
                  />
                )}
              </label>
            ))}
            {error && <div role="alert">{error}</div>}
            <footer>
              <button type="button" className="secondary" disabled={busy} onClick={close}>
                Anulează
              </button>
              <button className="primary" disabled={busy}>
                {busy ? 'Se salvează…' : popup.submit || 'Salvează'}
              </button>
            </footer>
          </form>
        )}
      </div>
    </dialog>
  )
}
export function Table({
  cols,
  rows,
  empty = 'Nu există înregistrări.',
}: {
  cols: string[]
  rows: ReactNode[][]
  empty?: string
}) {
  if (!rows.length)
    return (
      <div className="empty">
        <FolderOpen />
        {empty}
      </div>
    )
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j} data-label={cols[j]}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function Panel({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="card">
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}
export function Add({ label, run }: { label: string; run: () => void }) {
  return (
    <button className="primary" onClick={run}>
      <Plus />
      {label}
    </button>
  )
}
export function More({ label, run }: { label: string; run: () => void }) {
  return (
    <button className="link" onClick={run}>
      {label}
      <ChevronRight size={15} />
    </button>
  )
}
export function Progress({ p }: { p: Project }) {
  return (
    <div className="progress">
      <div>
        <i style={{ width: p.progress + '%' }} />
      </div>
      {p.progress}%
    </div>
  )
}
export function Tag({ children, tone = 'green' }: { children: ReactNode; tone?: string }) {
  return <span className={'tag ' + tone}>{children}</span>
}
export function info(rows: [string, ReactNode][]) {
  return (
    <dl>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
export function csv(name: string, rows: (string | number)[][]) {
  const content = rows
    .map((row) =>
      row
        .map((v) => {
          const s = String(v)
          return (
            '"' +
            (typeof v === 'string' && /^[=+@\-\t\r\n]/.test(s) ? "'" : '') +
            s.replaceAll('"', '""') +
            '"'
          )
        })
        .join(';'),
    )
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8' }))
  a.download = name + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function Export({ name, rows }: { name: string; rows: (string | number)[][] }) {
  return (
    <button className="secondary" onClick={() => csv(name, rows)}>
      <Download />
      Export CSV
    </button>
  )
}
export const cost = (p: Purchase) => lineBani(p.billed_qty || 0, p.billed_price || 0) / 100
