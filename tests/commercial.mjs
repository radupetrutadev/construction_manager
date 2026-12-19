import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { mockSupabase, testConfig } from './supabase.mjs'
import { date } from '../src/model.ts'

const server = await createServer({ server: { host: '127.0.0.1', port: 5197 }, define: testConfig })
let browser, page
try {
  await server.listen()
  await mkdir('test-results', { recursive: true })
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  page = await browser.newPage({ viewport: { width: 1380, height: 950 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (err) => {
    errors.push(err)
    console.error(err.message)
  })
  const { onboard, tables, org } = await mockSupabase(page)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const nav = (name) => page.getByRole('link', { name, exact: true }).click()
  const modal = page.getByRole('dialog')
  const field = (name) => page.locator('[name="' + name + '"]')
  const fill = async (values) => {
    for (const [k, v] of Object.entries(values)) await field(k).fill(v)
  }
  const submit = async (name = 'Salvează') => {
    await modal.getByRole('button', { name, exact: true }).click()
    await modal.waitFor({ state: 'hidden' })
  }
  const mobile = async (name) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({
      path: 'test-results/' + name + '-mobile.png',
      fullPage: true,
      animations: 'disabled',
    })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    await page.setViewportSize({ width: 1380, height: 950 })
  }
  const hash = (value) =>
    page.evaluate((v) => {
      location.hash = v
    }, value)
  await page.goto(server.resolvedUrls.local[0])
  await onboard()
  await nav('Devize')
  await click('Deviz nou')
  await fill({
    code: 'D-011',
    customer: 'Client SRL',
    name: 'Renovare hală',
    location: 'Brașov',
    notes: 'Termen de plată 30 zile',
  })
  await page.getByLabel('TVA (%)').fill('10')
  await click('Adaugă poziție')
  const addLine = async (i, name, unit, quantity, cost, price) => {
    const row = page.locator('.estimate-line').nth(i)
    for (const [j, value] of [name, unit, quantity, cost, price].entries())
      await row.locator('input').nth(j).fill(value)
  }
  await addLine(0, 'Glet', 'kg', '10', '18', '25')
  await addLine(1, 'Manoperă', 'ore', '4', '30', '50')
  await page.getByText('495 lei', { exact: true }).waitFor()
  await page.screenshot({ path: 'test-results/estimate.png', fullPage: true })
  await mobile('estimate')
  await click('Salvează ciorna')
  await click('D-011 · Renovare hală')
  await click('Modifică')
  await field('notes').fill('Plată la recepție')
  await click('Salvează ciorna')
  await click('Emite oferta')
  await submit('Emite oferta')
  await click('Acordă acces')
  await fill({ email: 'client@example.com' })
  await submit('Salvează accesul')
  await page.getByLabel('Link portal').waitFor()
  await page.emulateMedia({ media: 'print' })
  const printed = await page.locator('body').innerText()
  assert.match(printed, /Plată la recepție/)
  assert.match(printed, /495 lei/)
  assert.doesNotMatch(
    printed,
    /Intern|Profit|300 lei|150 lei|client@example|Financiar|Portal client/,
  )
  await page.pdf({ path: 'test-results/offer.pdf', format: 'A4' })
  await page.emulateMedia({ media: 'screen' })
  await hash('portal')
  await btn('Acceptă oferta').waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), /Profit|300 lei|150 lei|Financiar/)
  await mobile('portal')
  await page.screenshot({ path: 'test-results/portal.png', fullPage: true })
  await click('Acceptă oferta')
  await submit('Acceptă oferta')
  await page.getByText(/Acceptată/).waitFor()
  await nav('Compania mea')
  await nav('Devize')
  await click('D-011 · Renovare hală')
  await click('Creează șantier')
  await fill({ lead: 'Dana' })
  await submit('Creează șantier')
  await page.getByText('33,3%').waitFor()
  await click('Editează prognoza')
  await fill({ remaining: '500' })
  await submit()
  await page.getByText(/Pierdere estimată de 50 lei/).waitFor()
  const site = tables.projects[0]
  tables.documents.push({
    company_id: org.id,
    project_id: site.id,
    id: crypto.randomUUID(),
    path: 'file',
    name: 'photo.jpg',
    created_at: new Date().toISOString(),
  })
  await page.reload()
  await click('Documente și client')
  await click('Acordă acces')
  await fill({ email: 'client@example.com' })
  await modal.getByLabel('photo.jpg').check()
  await submit('Salvează accesul')
  await click('Modifică accesul')
  assert.equal(await modal.getByLabel('photo.jpg').isChecked(), true)
  await fill({ email: 'different@example.com' })
  assert.equal(await modal.getByLabel('photo.jpg').isChecked(), false)
  await click('Anulează')
  await hash('portal')
  await btn('Descarcă photo.jpg').waitFor()
  await page.route('https://fixture.invalid/storage/v1/object/**', (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvPqQAAAABJRU5ErkJggg==',
        'base64',
      ),
    }),
  )
  await click('Vezi fotografia')
  await modal.locator('img').evaluate((img) => img.decode())
  await modal.getByRole('button', { name: 'Închide' }).click()
  await hash('projects/' + site.id)
  await click('Documente și client')
  await click('Revocă accesul')
  await submit('Revocă accesul')
  assert.deepEqual(site.client_files, [])
  await nav('Planificare')
  for (const name of ['Tencuire', 'Finisaje']) {
    await click('Sarcină nouă')
    await fill({ name, assignee: 'Echipa 1', start_day: date(1), deadline: date(4) })
    await submit()
  }
  await page.getByText('Suprapunere · Tencuire').waitFor()
  await page.screenshot({ path: 'test-results/gantt.png', fullPage: true, animations: 'disabled' })
  const bar = page.getByRole('button', { name: /Finisaje ·/ })
  const rect = await bar.boundingBox()
  const width = await page
    .locator('.gantt-track')
    .first()
    .evaluate((el) => el.clientWidth / 14)
  await page.mouse.move(rect.x + 10, rect.y + 10)
  await page.mouse.down()
  await page.mouse.move(rect.x + 10 + width * 5, rect.y + 10, { steps: 10 })
  await page.mouse.up()
  await modal.waitFor()
  assert.equal(await field('deadline').inputValue(), date(9))
  await submit()
  assert.equal(tables.site_tasks[0].start_day, date(6))
  assert.equal(await page.getByText(/Suprapunere ·/).count(), 0)
  await page.getByLabel('Interval', { exact: true }).selectOption('28')
  await mobile('schedule')
  await page.setViewportSize({ width: 390, height: 844 })
  await bar.click()
  await field('start_day').fill(date(12))
  await modal.getByRole('button', { name: 'Salvează' }).click()
  await modal.getByRole('alert').waitFor()
  await click('Anulează')
  await page.setViewportSize({ width: 1380, height: 950 })
  const purchase = {
    company_id: org.id,
    project_id: site.id,
    id: crypto.randomUUID(),
    version: 0,
    name: 'Glet',
    unit: 'kg',
    received: 10,
    quantity: 10,
    status: 'delivered',
    needed: date(),
    quote_id: 'quote',
    created_at: new Date().toISOString(),
    consumed: 0,
  }
  tables.purchases.push(purchase)
  tables.suppliers.push({ company_id: org.id, id: 'supplier', name: 'Furnizor' })
  tables.quotes.push({
    company_id: org.id,
    purchase_id: purchase.id,
    supplier_id: 'supplier',
    id: 'quote',
    price: 18,
  })
  await hash('purchases/' + purchase.id)
  await page.reload()
  await click('Adaugă factura')
  const upload = (xml) =>
    modal
      .locator('input[type=file]')
      .setInputFiles({ name: 'invoice.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) })
  await upload('<!DOCTYPE invoice><invoice/>')
  await modal.getByText(/DTD/).waitFor()
  const line = (name, qty, amount, total) => `<cac:InvoiceLine>
  <cbc:InvoicedQuantity unitCode="KGM">${qty}</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="RON">${total}</cbc:LineExtensionAmount>
  <cac:Item><cbc:Name>${name}</cbc:Name></cac:Item>
  <cac:Price><cbc:PriceAmount currencyID="RON">${amount}</cbc:PriceAmount><cbc:BaseQuantity>10</cbc:BaseQuantity></cac:Price>
 </cac:InvoiceLine>`
  const xml = `<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2">
 <cbc:ID>INV-077</cbc:ID><cbc:IssueDate>2026-03-15</cbc:IssueDate><cbc:DocumentCurrencyCode>RON</cbc:DocumentCurrencyCode>
 ${line('Alt produs', 1, 20, 2)}${line('Glet', 9, 165, 148.5)}</Invoice>`
  await upload(xml.replace('>RON<', '>EUR<'))
  await modal.getByText(/numai facturi în RON/).waitFor()
  await upload(xml)
  await modal.getByLabel('Poziție din factură').selectOption('1')
  assert.equal(await field('invoice').inputValue(), 'INV-077')
  assert.equal(await field('billed_date').inputValue(), '2026-03-15')
  assert.equal(await field('billed_qty').inputValue(), '9')
  assert.equal(await field('billed_price').inputValue(), '16.5')
  assert.equal(purchase.status, 'delivered')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await page.screenshot({ path: 'test-results/invoice-mobile.png' })
  await fill({ billed_price: '16.51' })
  await submit()
  assert.equal(purchase.billed_price, 16.51)
  assert.deepEqual(errors, [])
  console.log('Quote, print, portal, conversion, forecast, schedule and invoice import passed')
} catch (error) {
  if (page) await page.screenshot({ path: 'test-results/commercial-error.png' })
  throw error
} finally {
  await browser?.close()
  await server.close()
}
