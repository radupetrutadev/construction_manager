import { createClient } from '@supabase/supabase-js'
import {
  empty,
  type Data,
  type Key,
  type Tables,
  type Org,
  type Member,
  type SiteTask,
  type TaskEvent,
} from './model.ts'
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const db =
  url &&
  key &&
  /^https?:\/\/[^\s]+$/.test(url) &&
  URL.canParse(url) &&
  !key.startsWith('sb_secret_')
    ? createClient(url, key)
    : null

export const configured = db !== null
export function client() {
  if (!db) throw Error('Serviciul este indisponibil momentan.')
  return db
}
export function friendly(e: unknown) {
  const err = e as { code?: string; message?: string }
  if (err.code === '23505') return 'Acest element există deja.'
  if (err.code === '42501') return 'Nu ai permisiunea necesară.'
  if (err.code === 'PGRST116') return 'Datele s-au modificat. Reîncarcă pagina.'
  if (err.message === 'Invalid login credentials') return 'E-mail sau parolă incorectă.'
  if (err.message === 'Email not confirmed') return 'Confirmă mai întâi adresa de e-mail.'
  return err.message || 'Operațiunea a eșuat.'
}
export async function organizations() {
  const { data, error } = await client().from('companies').select('id,name').order('created_at')
  if (error) throw error
  return data as Org[]
}
export async function members(org: string) {
  const { data, error } = await client().from('members').select('*').eq('company_id', org)
  if (error) throw error
  return data as Member[]
}
export async function taskHistory(task: SiteTask) {
  const { data, error } = await client()
    .from('task_events')
    .select('version,actor,created_at,snapshot')
    .eq('company_id', task.company_id)
    .eq('task_id', task.id)
    .order('version', { ascending: false })
    .limit(100)
  if (error) throw error
  return data as TaskEvent[]
}
export async function read(org: string): Promise<Data> {
  const db = client()
  const d = empty()
  await Promise.all(
    (Object.keys(d) as Key[]).map(async (k) => {
      let offset = 0
      while (true) {
        const { data, error, count } = await db
          .from(k)
          .select('*', { count: 'exact' })
          .eq('company_id', org)
          .order('created_at', { ascending: false })
          .order('id')
          .range(offset, offset + 499)
        if (error) throw error
        d[k].push(...(data as never[]))
        offset += data.length
        if (!data.length || offset >= (count ?? 0)) break
      }
    }),
  )
  return d
}
export async function save<K extends Key>(
  d: Data,
  org: string,
  table: K,
  values: Partial<Tables[K]>,
  id?: string,
) {
  const next = { ...d }
  const rows = d[table] as Tables[K][]
  const db = client()
  let query = id
    ? db
        .from(table)
        .update(values as Record<string, unknown>)
        .eq('company_id', org)
        .eq('id', id)
    : db.from(table).insert({ ...values, company_id: org })
  if (
    id &&
    (table === 'purchases' ||
      table === 'site_tasks' ||
      table === 'estimates' ||
      table === 'projects')
  ) {
    const old = d[table as 'purchases' | 'site_tasks' | 'estimates' | 'projects'].find(
      (p) => p.id === id,
    )
    if (!old) throw Error('Înregistrarea nu mai este disponibilă. Reîncarcă pagina.')
    query = query.eq('version', old.version)
  }
  const { data, error } = await query.select().single()
  if (error) throw error
  const row = data as Tables[K]
  next[table] = (id ? rows.map((r) => (r.id === id ? row : r)) : [row, ...rows]) as Data[K]
  if (table === 'purchases') {
    const { data, error } = await db
      .from('purchase_history')
      .select('*')
      .eq('company_id', org)
      .eq('purchase_id', row.id)
      .order('created_at', { ascending: false })
    if (!error)
      next.purchase_history = [
        ...data,
        ...d.purchase_history.filter((h) => h.purchase_id !== row.id),
      ]
  }
  return next
}
export async function upload(org: string, file: File) {
  if (
    !file.size ||
    file.size > 5 * 1024 * 1024 ||
    !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)
  )
    throw Error('Alege un PDF, PNG sau JPEG de dimensiune permisă.')
  const id = crypto.randomUUID()
  const path = org + '/' + id
  const { error } = await client().storage.from('site-documents').upload(path, file)
  if (error) throw error
  return { id, path, name: file.name }
}
export async function fileBlob(path: string) {
  const { data, error } = await client().storage.from('site-documents').download(path)
  if (error) throw error
  return data
}
export async function download(file: Pick<Tables['documents'], 'name' | 'path'>) {
  const href = URL.createObjectURL(await fileBlob(file.path))
  const a = document.createElement('a')
  a.href = href
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 30000)
}
