import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
// Force the local demo even when real credentials are configured.
const server = await createServer({
  server: { host: '127.0.0.1', port: 5195 },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': '""',
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '""',
  },
})
let browser
try {
  await server.listen()
  await mkdir('test-results', { recursive: true })
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  const errors = []
  page.on('pageerror', (err) => {
    errors.push(err)
    console.error(err.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 200))
  })
  page.setDefaultTimeout(4500)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const nav = (name) => page.getByRole('link', { name }).click()
  const modal = page.getByRole('dialog')
  const submit = async (name = 'Salvează') => {
    await modal.getByRole('button', { name, exact: true }).click()
    await modal.waitFor({ state: 'hidden' })
  }
  const fill = async (values) => {
    for (const [name, value] of Object.entries(values)) {
      const field = modal.locator('[name="' + name + '"]')
      if (typeof value === 'number') await field.selectOption({ index: value })
      else await field.fill(value)
    }
  }
  await page.goto(server.resolvedUrls.local[0])
  await page.getByRole('heading', { name: 'Panou general' }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'test-results/dashboard.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: 'test-results/mobile.png', animations: 'disabled' })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await click('Meniu')
  await nav('Aprovizionare')
  await click('Cerere nouă')
  await fill({ project_id: 1, name: 'Pietriș test', quantity: '10', unit: 'tone' })
  await submit()
  await click('Pietriș test')
  await click('Aprobă cererea')
  await submit('Aprobă')
  await click('Adaugă ofertă')
  await fill({ supplier_id: 1, price: '15' })
  await submit()
  await click('Selectează oferta')
  await submit('Comandă')
  await click('Înregistrează recepția')
  await fill({ received: '9' })
  await submit()
  await click('Adaugă factura')
  await fill({ invoice: 'AB-999', billed_qty: '10' })
  await submit()
  await page.getByText('Diferență între comandă', { exact: false }).waitFor()
  await click('Marchează achitată')
  await fill({ review: 'Recepție diferență confirmată' })
  await submit('Confirmă plata')
  await page.reload()
  await page.getByText('Achitat', { exact: true }).first().waitFor()
  await page.setViewportSize({ width: 1366, height: 840 })
  await nav('Gestiune')
  await page.getByRole('row').filter({ hasText: 'Pietriș test' }).getByRole('button').click()
  await fill({ used: '3' })
  await submit()
  await page.getByText('6 tone', { exact: true }).waitFor()
  await nav('Financiar')
  await page.getByText('Pietriș test · AB-999').waitFor()
  await nav('Panou general')
  await click('Adaugă')
  await click('Șantier nou')
  await fill({ name: 'Șantier test', budget: '40000', location: 'Iași', lead: 'Alex' })
  await submit()
  await page.keyboard.press('Control+k')
  await page.getByPlaceholder('Caută în companie…').fill('santier test')
  await modal.getByRole('button', { name: /Șantier test/ }).click()
  await click('Actualizează progresul')
  await fill({ progress: '45' })
  await submit()
  await page.getByText('45%', { exact: true }).waitFor()
  await click('Lucrare nouă')
  await fill({ name: 'Extra test', amount: '123' })
  await submit()
  await click('Aprobare')
  await fill({ approval: 'Test A' })
  await submit()
  await click('Finalizează')
  await submit('Finalizează')
  await click('Adaugă referință')
  await fill({ invoice: 'F-21' })
  await submit()
  await page.getByText('F-21').waitFor()
  for (const name of ['Personal', 'Utilaje', 'Documente', 'Rapoarte', 'Asistent', 'Setări']) {
    await nav(name)
    await page.getByRole('heading', { name, exact: true }).waitFor()
  }
  assert.deepEqual(errors, [])
  console.log('Demo browser workflow passed')
} finally {
  await browser?.close()
  await server.close()
}
