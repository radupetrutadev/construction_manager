import { lineBani } from './model.ts'

const invoiceNS = 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2'
const basic = 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2'
const aggregate = 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2'
const children = (el: Element | undefined, name: string, ns: string) =>
  el ? [...el.children].filter((c) => c.localName === name && c.namespaceURI === ns) : []
const child = (el: Element | undefined, name: string) => children(el, name, aggregate)[0]
const field = (el: Element | undefined, name: string) => children(el, name, basic)[0]
const text = (el?: Element) => el?.textContent?.trim() || ''
const number = (el?: Element) => (/^\d+(\.\d+)?$/.test(text(el)) ? Number(text(el)) : NaN)

export async function extractInvoice(file: File) {
  if (!file.size || file.size > 5 * 1024 * 1024) throw Error('Alege un fișier XML de maximum 5 MB.')
  const xml = await file.text()
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Declarațiile DTD nu sunt acceptate.')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const root = doc.documentElement
  if (
    root.localName !== 'Invoice' ||
    root.namespaceURI !== invoiceNS ||
    doc.querySelector('parsererror')
  )
    throw Error('Alege o factură în format XML UBL.')
  if (text(field(root, 'DocumentCurrencyCode')) !== 'RON')
    throw Error('Importul acceptă numai facturi în RON.')
  const invoice = text(field(root, 'ID')),
    billed_date = text(field(root, 'IssueDate'))
  if (
    !invoice ||
    invoice.length > 160 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(billed_date) ||
    !Number.isFinite(Date.parse(billed_date)) ||
    new Date(billed_date).toISOString().slice(0, 10) !== billed_date
  )
    throw Error('Verifică numărul și data facturii.')
  const party = child(child(root, 'AccountingSupplierParty'), 'Party')
  const supplier =
    text(field(child(party, 'PartyLegalEntity'), 'RegistrationName')) ||
    text(field(child(party, 'PartyName'), 'Name'))
  const lines = children(root, 'InvoiceLine', aggregate).map((line, i) => {
    const qty = field(line, 'InvoicedQuantity')
    const quantity = number(qty)
    const price = child(line, 'Price')
    const base = field(price, 'BaseQuantity')
    const amount = field(price, 'PriceAmount')
    const extension = field(line, 'LineExtensionAmount')
    const net = number(extension)
    const each = number(amount) / (base ? number(base) : 1)
    const cents = Math.round(net * 100)
    // Include line discounts in the effective price. Never silently change the line total.
    const rate = [each, net / quantity]
      .map((v) => Math.round(v * 100) / 100)
      .find((v) => v > 0 && v <= 999999999 && lineBani(quantity, v) === cents)
    const valid =
      quantity > 0 &&
      quantity <= 999999999 &&
      Math.round(quantity * 1000) / 1000 === quantity &&
      net > 0 &&
      cents / 100 === net &&
      Number.isSafeInteger(cents) &&
      Number.isFinite(each) &&
      each > 0 &&
      [extension, amount].every((el) => (el?.getAttribute('currencyID') || 'RON') === 'RON')
    return {
      name: text(field(child(line, 'Item'), 'Name')) || 'Poziția ' + (i + 1),
      unit: qty?.getAttribute('unitCode') || '',
      quantity,
      price: valid ? rate : undefined,
      net,
    }
  })
  if (!lines.some((l) => l.price != null))
    throw Error(
      'Nicio poziție compatibilă. Verifică moneda, cantitatea și prețul net cu două zecimale sau introdu datele manual.',
    )
  return { invoice, billed_date, supplier, lines, adjustments: !!child(root, 'AllowanceCharge') }
}
