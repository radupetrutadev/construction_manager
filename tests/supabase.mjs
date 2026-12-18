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

    if (pathname === '/rest/v1/rpc/estimate_action') {
      const { estimate_id, expected, operation, payload } = req.postDataJSON()
      const e = tables.estimates.find((r) => r.id === estimate_id)
      assert.equal(e.version, expected)
      e.version++
      if (operation === 'issue') Object.assign(e, { status: 'issued', issued_on: '2026-01-02' })
      else if (operation === 'client_accept')
        Object.assign(e, {
          status: 'accepted',
          decision_ref: 'Portal',
          decided_at: new Date().toISOString(),
        })
      else if (operation === 'convert') {
        assert.equal(e.status, 'accepted')
        assert.ok(!e.project_id)
        e.project_id = crypto.randomUUID()
        const total = (k) => e.items.reduce((s, i) => s + i.quantity * i[k], 0)
        tables.projects.unshift({
          id: e.project_id,
          company_id: e.company_id,
          name: e.name,
          location: e.location,
          progress: 0,
          budget: total('cost'),
          contract_value: total('price'),
          ...payload,
          client_files: [],
          version: 0,
        })
        return send(e.project_id)
      } else assert.fail(operation)
      return send(e.id)
    }
    if (pathname === '/rest/v1/rpc/share_client') {
      const { target, expected, resource, address, files } = req.postDataJSON()
      const row = tables[resource + 's'].find((r) => r.id === target)
      assert.equal(row.version, expected)
      Object.assign(row, {
        client_id: address ? 'client' : null,
        client_email: address,
        version: expected + 1,
      })
      if (resource === 'project') row.client_files = files
      return route.fulfill({ status: 204 })
    }
    if (pathname === '/rest/v1/rpc/client_feed') {
      const offers = tables.estimates
        .filter((e) => e.client_id)
        .map((e) => ({ ...e, company: org.name, items: e.items.map(({ cost, ...rest }) => rest) }))
      const sites = tables.projects
        .filter((p) => p.client_id)
        .map((p) => ({
          ...p,
          company: org.name,
          files: tables.documents.filter((d) => p.client_files.includes(d.id)),
        }))
      return send({ offers, sites })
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
      if (table === 'projects') Object.assign(row, { version: 0, progress: 0, client_files: [] })
      if (table === 'estimates') Object.assign(row, { version: 0, status: 'draft' })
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
      if (['purchases', 'site_tasks', 'estimates', 'projects'].includes(table)) row.version++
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
