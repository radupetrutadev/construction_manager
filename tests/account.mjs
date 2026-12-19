import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mockSupabase, testConfig } from './supabase.mjs'
import { mkdir } from 'node:fs/promises'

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
    await mkdir('test-results', { recursive: true })
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    const modal = page.getByRole('dialog')
    const snapshot = async (name, width) => {
      await page.setViewportSize({ width, height: 844 })
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: 'test-results/' + name + '.png', animations: 'disabled' })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    }
    await snapshot('sign-in', 1366)
    await click('Portal client')
    await page.getByText('Folosește adresa pe care ai comunicat-o constructorului.').waitFor()
    assert.equal(new URL(page.url()).hash, '#portal')
    await snapshot('sign-in-mobile', 390)
    await click('Companie')
    assert.equal(await page.locator('main').count(), 0)
    await page.getByRole('button', { name: 'Creează un cont' }).click()
    await page.getByRole('heading', { name: 'Creează un cont' }).waitFor()
    await page.getByRole('button', { name: 'Am deja cont' }).click()
    await onboard()
    await page.getByRole('heading', { name: 'Cu ce vrei să începi?' }).waitFor()
    assert.equal(await page.locator('.stat strong').count(), 0)
    assert.equal(await page.locator('.discover button').count(), 6)
    assert.equal(await page.getByText(/Old project|Mod demo|Nord Construct/).count(), 0)
    await page.getByRole('button', { name: /Materiale și stocuri/ }).click()
    await modal.getByRole('heading', { name: 'Materiale și stocuri' }).waitFor()
    await snapshot('guide-mobile', 390)
    await modal.getByRole('button', { name: 'Gestiune' }).click()
    await page.getByRole('heading', { name: 'Gestiune', exact: true }).waitFor()
    await click('Ghid')
    await modal.getByRole('heading', { name: 'Materiale și stocuri' }).waitFor()
    await click('Toate ghidurile')
    assert.equal(await modal.locator('.topic-list button').count(), 6)
    await page.keyboard.press('Escape')
    await click('Mai multe')
    await page.getByRole('link', { name: 'Planificare' }).click()
    await page.getByRole('heading', { name: 'Planificare', exact: true }).waitFor()
    await click('Sarcini')
    await page.getByRole('heading', { name: 'Sarcini', exact: true }).waitFor()
    await page.getByRole('heading', { name: 'Începe cu un șantier' }).waitFor()
    await click('Acasă')
    await page.getByRole('heading', { name: 'Cu ce vrei să începi?' }).waitFor()
    await page.keyboard.press('Control+k')
    await modal.getByRole('textbox').fill('pontaj')
    await modal.getByRole('textbox').press('Enter')
    await page.getByRole('heading', { name: 'Personal', exact: true }).waitFor()
    await click('Acasă')
    await page.getByRole('heading', { name: 'Cu ce vrei să începi?' }).waitFor()
    await page.setViewportSize({ width: 1366, height: 840 })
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
    assert.deepEqual(await page.locator('.stat strong').allTextContents(), [
      '1',
      '0lei',
      '0lei',
      '0lei',
    ])
    assert.equal(tables.projects[0].company_id, org.id)
    await snapshot('dashboard-active', 1366)
    await click('Adaugă o sarcină')
    assert.equal(
      await modal.locator('select[name="project_id"]').inputValue(),
      tables.projects[0].id,
    )
    await click('Anulează')
    await click('Deschide Test online')
    await page.getByRole('button', { name: 'Buget și profit', exact: true }).waitFor()
    await snapshot('site', 1366)
    await snapshot('site-mobile', 390)
    await click('Buget și profit')
    await page.getByRole('heading', { name: 'Profit la finalizare' }).waitFor()
    await page.setViewportSize({ width: 1366, height: 840 })
    await page.reload()
    await page.getByRole('heading', { name: 'Profit la finalizare' }).waitFor()
    await page.getByText('Test online', { exact: false }).first().waitFor()
    await click('Ghid')
    await modal.getByRole('heading', { name: 'Buget și profit' }).waitFor()
    await page.keyboard.press('Escape')
    await click('Activitate')
    await page.getByRole('heading', { name: 'Sarcini deschise · 0' }).waitFor()
    await click('Ghid')
    await modal.getByRole('button', { name: 'Planificare' }).click()
    await page.getByRole('heading', { name: 'Grafic Gantt' }).waitFor()
    assert.equal(
      await page.getByLabel('Șantier', { exact: true }).inputValue(),
      tables.projects[0].id,
    )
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
