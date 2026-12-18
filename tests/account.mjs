import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  server: { host: '127.0.0.1', port: 5196 },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': '"https://fixture.invalid"',
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '"sb_publishable_fake"',
  },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const user = { id: crypto.randomUUID(), email: 'owner@example.com' }
  const org = { id: crypto.randomUUID(), name: 'Fixture Company' }
  let project,
    active = false
  await page.route('https://fixture.invalid/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    const send = (json) => route.fulfill({ json })
    if (path === '/auth/v1/token')
      return send({
        user,
        access_token: 'test-session',
        refresh_token: 'test-refresh',
        expires_in: 3600,
        token_type: 'bearer',
      })
    if (path === '/auth/v1/user') return send(user)
    if (path === '/rest/v1/companies') return send(active ? [org] : [])
    if (path === '/rest/v1/rpc/create_company') {
      active = req.postDataJSON().company_name === org.name
      return send(org.id)
    }
    if (path === '/rest/v1/members')
      return send([{ company_id: org.id, user_id: user.id, email: user.email, role: 'admin' }])
    if (path === '/rest/v1/projects' && req.method() === 'POST') {
      project = {
        ...req.postDataJSON(),
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
      }
      return send(project)
    }
    if (path === '/rest/v1/projects' && project) return send([project])
    return send([])
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.getByLabel('E-mail').fill(user.email)
  await page.getByLabel('Parolă').fill('only-for-this-test')
  await page.getByRole('button', { name: 'Intră în cont' }).click()
  await page.getByLabel('Companie nouă').fill(org.name)
  await page.getByRole('button', { name: 'Creează companie' }).click()
  await page.getByRole('button', { name: 'Adaugă primul șantier' }).click()
  for (const [k, v] of Object.entries({
    name: 'Test online',
    location: 'Cluj',
    lead: 'Alex',
    budget: '10000',
  }))
    await page.locator('[name="' + k + '"]').fill(v)
  await page.getByRole('button', { name: 'Salvează' }).click()
  await page.getByText('Test online', { exact: false }).first().waitFor()
  assert.equal(project.company_id, org.id)
  assert.equal(await page.getByText('Mod demo').count(), 0)
  console.log('Simulated Supabase login, onboarding and project insert passed')
} finally {
  await browser?.close()
  await server.close()
}
