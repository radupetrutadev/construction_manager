import assert from 'node:assert/strict'

// Keep browser tests isolated even if the developer has a live project configured.
export const testConfig = {
  'import.meta.env.VITE_SUPABASE_URL': '"https://fixture.invalid"',
  'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '"sb_publishable_fake"',
}

export async function mockSupabase(page) {
  const user = { id: crypto.randomUUID(), email: 'owner@example.com' }
  const org = { id: crypto.randomUUID(), name: 'Fixture Company' }
  const tables = { companies: [], members: [], purchase_history: [], task_events: [] }
  await page.route('https://fixture.invalid/**', async (route) => {
    const req = route.request()
    const { pathname, searchParams } = new URL(req.url())
    const send = (json) => route.fulfill({ json })
    if (pathname === '/auth/v1/token')
      return send({
        user,
        access_token: 'test-session',
        refresh_token: 'test-refresh',
        token_type: 'bearer',
        expires_in: 3600,
      })
    if (pathname === '/auth/v1/user') return send(user)
    if (pathname === '/auth/v1/logout') return route.fulfill({ status: 204 })
    if (pathname === '/rest/v1/rpc/create_company') {
      assert.equal(req.postDataJSON().company_name, org.name)
      tables.companies.push(org)
      tables.members.push({
        company_id: org.id,
        user_id: user.id,
        email: user.email,
        role: 'admin',
      })
      return send(org.id)
    }

    const table = pathname.split('/').pop()
    const rows = (tables[table] ??= [])
    const matches = (row) =>
      [...searchParams].every(([key, val]) => !val.startsWith('eq.') || val === 'eq.' + row[key])
    if (req.method() === 'GET') return send(rows.filter(matches))
    const body = req.postDataJSON()
    let row
    if (req.method() === 'POST') {
      assert.equal(body.company_id, org.id)
      row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...body }
      if (table === 'changes') row.status = 'proposed'
      if (table === 'site_tasks') Object.assign(row, { status: 'open', version: 0, note: '' })
      if (table === 'purchases') Object.assign(row, { version: 0, consumed: 0 })
      rows.unshift(row)
    } else {
      assert.equal(req.method(), 'PATCH')
      if (table === 'site_tasks') assert.ok(searchParams.has('version'))
      row = rows.find(matches)
      if (!row)
        return route.fulfill({ status: 406, json: { code: 'PGRST116', message: 'Stale update' } })
      assert.ok(row)
      Object.assign(row, body)
      if (table === 'purchases' || table === 'site_tasks') row.version++
    }
    if (table === 'purchases')
      tables.purchase_history.unshift({
        id: crypto.randomUUID(),
        company_id: org.id,
        purchase_id: row.id,
        created_at: new Date().toISOString(),
        snapshot: { ...row },
      })
    if (table === 'site_tasks')
      tables.task_events.unshift({
        company_id: org.id,
        task_id: row.id,
        actor: user.id,
        version: row.version,
        created_at: new Date().toISOString(),
        snapshot: { ...row },
      })
    return send(row)
  })

  async function onboard() {
    await page.getByLabel('E-mail').fill(user.email)
    await page.getByLabel('Parolă').fill('only-for-this-test')
    await page.getByRole('button', { name: 'Intră în cont' }).click()
    await page.getByLabel('Companie nouă').fill(org.name)
    await page.getByRole('button', { name: 'Creează companie' }).click()
    await page.getByRole('button', { name: 'Adaugă primul șantier' }).waitFor()
  }
  return { onboard, tables, user, org }
}
