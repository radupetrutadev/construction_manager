import { createClient } from '@supabase/supabase-js'
import {
  demo,
  empty,
  type Data,
  type Key,
  type Tables,
  type Org,
  type Member,
  type Purchase,
} from './model.ts'
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
export const configurationError =
  (url || key) &&
  (!url ||
    !key ||
    !/^https?:\/\/[^\s]+$/.test(url) ||
    !URL.canParse(url) ||
    key.startsWith('sb_secret_'))
    ? 'Verifică URL-ul Supabase și cheia publică din .env.local.'
    : ''
export const db = !configurationError && url && key ? createClient(url, key) : null
const cache = 'structura.demo.1'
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
  const { data, error } = await db!.from('companies').select('id,name').order('created_at')
  if (error) throw error
  return data as Org[]
}
export async function members(org: string) {
  const { data, error } = await db!.from('members').select('*').eq('company_id', org)
  if (error) throw error
  return data as Member[]
}
export async function read(org: string): Promise<Data> {
  if (!db) {
    const saved = localStorage.getItem(cache)
    return saved ? { ...empty(), ...JSON.parse(saved) } : demo()
  }
  const d = empty()
  await Promise.all(
    (Object.keys(d) as Key[]).map(async (k) => {
      let offset = 0
      while (true) {
        const { data, error, count } = await db!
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
  const old = rows.find((r) => r.id === id)
  let row: Tables[K]
  if (db) {
    let query = id
      ? db
          .from(table)
          .update(values as Record<string, unknown>)
          .eq('company_id', org)
          .eq('id', id)
      : db.from(table).insert({ ...values, company_id: org })
    if (id && table === 'purchases') query = query.eq('version', (old as Purchase).version)
    const { data, error } = await query.select().single()
    if (error) throw error
    row = data as Tables[K]
  } else {
    row = {
      ...(table === 'changes' ? { status: 'proposed' } : {}),
      id: crypto.randomUUID(),
      company_id: org,
      created_at: new Date().toISOString(),
      ...old,
      ...values,
    } as Tables[K]
    if (table === 'purchases') {
      const p = row as Purchase
      p.version = old ? (old as Purchase).version + 1 : 0
      p.consumed ??= 0
      next.purchase_history = [
        {
          id: crypto.randomUUID(),
          company_id: org,
          created_at: new Date().toISOString(),
          purchase_id: row.id,
          snapshot: p,
        },
        ...d.purchase_history,
      ]
    }
  }
  next[table] = (id ? rows.map((r) => (r.id === id ? row : r)) : [row, ...rows]) as Data[K]
  if (db && table === 'purchases') {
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
  if (!db) localStorage.setItem(cache, JSON.stringify(next))
  return next
}
export async function upload(org: string, file: File) {
  if (
    !file.size ||
    file.size > (db ? 5 : 1) * 1024 * 1024 ||
    !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)
  )
    throw Error('Alege un PDF, PNG sau JPEG de dimensiune permisă.')
  const id = crypto.randomUUID()
  let path = org + '/' + id
  if (db) {
    const { error } = await db.storage.from('site-documents').upload(path, file)
    if (error) throw error
  } else {
    path = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
  }
  return { id, path, name: file.name }
}
export async function download(file: Tables['documents']) {
  let href = file.path
  if (db) {
    const { data, error } = await db.storage.from('site-documents').download(file.path)
    if (error) throw error
    href = URL.createObjectURL(data)
  }
  const a = document.createElement('a')
  a.href = href
  a.download = file.name
  a.click()
  if (db) setTimeout(() => URL.revokeObjectURL(href), 30000)
}
