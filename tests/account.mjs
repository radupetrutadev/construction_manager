import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mockSupabase, testConfig } from './supabase.mjs'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
async function checkAccount(define, configured) {
  const server = await createServer({ server: { host: '127.0.0.1', port: 5196 }, define })
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  try {
    await server.listen()
    const { user, org, tables, onboard } = await mockSupabase(page)
    await page.addInitScript(() =>
      localStorage.setItem(
        'structura.demo.1',
        JSON.stringify({ projects: [{ name: 'Old project' }] }),
      ),
    )
    await page.goto(server.resolvedUrls.local[0])
    if (!configured) {
      await page.getByRole('alert').waitFor()
      assert.equal(await page.locator('main, form').count(), 0)
      return
    }

    await page.getByRole('heading', { name: 'Autentificare' }).waitFor()
    assert.equal(await page.locator('main').count(), 0)
    await page.getByRole('button', { name: 'Creează un cont' }).click()
    await page.getByRole('heading', { name: 'Creează un cont' }).waitFor()
    await page.getByRole('button', { name: 'Am deja cont' }).click()
    await onboard()
    await page.getByText('Niciun șantier de afișat.').waitFor()
    assert.deepEqual(await page.locator('.stat strong').allTextContents(), [
      '0',
      '0lei',
      '0lei',
      '0lei',
    ])
    assert.equal(await page.getByText(/Old project|Mod demo|Nord Construct/).count(), 0)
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
    assert.equal(tables.projects[0].company_id, org.id)
    await page.reload()
    await page.getByText('Test online', { exact: false }).first().waitFor()
    await page.getByRole('link', { name: 'Setări' }).click()
    await page.getByText(user.email).first().waitFor()
    await page.getByRole('button', { name: 'Ieși din cont' }).click()
    await page.getByRole('heading', { name: 'Autentificare' }).waitFor()
    assert.equal(await page.locator('main').count(), 0)
  } finally {
    await page.close()
    await server.close()
  }
}
try {
  await checkAccount(
    {
      'import.meta.env.VITE_SUPABASE_URL': '""',
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '""',
    },
    false,
  )
  await checkAccount(testConfig, true)
  console.log('Missing configuration, sign-in, empty company, persistence and sign-out passed')
} finally {
  await browser.close()
}
