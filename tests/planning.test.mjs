import assert from 'node:assert/strict'
import test from 'node:test'
import { empty, lineBani } from '../src/model.ts'
import { materialRisk, projectBudgets, priceHistory } from '../src/planning.ts'

test('90-day supplier benchmark weights quantities, excludes wrong units, dates and companies', () => {
  const current = { company_id: 'a', id: 'order', name: 'Piatră  spartă', unit: 't' }
  const bill = {
    company_id: 'a',
    name: 'piatră spartă ',
    unit: 'T',
    id: '1',
    status: 'paid',
    billed_date: '2026-03-31',
    billed_price: 50,
    billed_qty: 2,
  }
  const now = new Date(2026, 3, 1, 13)
  const unrelated = [
    { ...bill, unit: 'kg' },
    { ...bill, company_id: 'b' },
    { ...bill, name: 'Pietriș' },
    { ...bill, billed_date: '2025-12-01' },
    { ...bill, billed_date: '2026-05-01' },
  ]
  assert.equal(priceHistory(unrelated, current, now), null)
  const result = priceHistory(
    [
      ...unrelated,
      bill,
      { ...bill, id: '2', status: 'invoiced', billed_price: 100, billed_qty: 8 },
    ],
    current,
    now,
  )
  assert.equal(result.matches.length, 2)
  assert.equal(result.unitPrice, 90)
  assert.equal(priceHistory([{ ...bill, billed_qty: 0.001 }], current, now).unitPrice, 50)
})

test('commitments become actuals once, including final short deliveries and mismatched bills', () => {
  const d = empty()
  d.projects = [
    { id: 'a', budget: 150 },
    { id: 'b', budget: 200 },
  ]
  d.entries = [
    { kind: 'income', amount: 200, day: '2026-01-02', project_id: 'a' },
    { kind: 'expense', amount: 10.15, day: '2026-01-02', project_id: 'a' },
  ]
  d.changes = [
    { project_id: 'a', status: 'done', amount: 50 },
    { project_id: 'a', status: 'billed', amount: 60 },
  ]
  const order = { id: 'item', project_id: 'a', status: 'approved', quantity: 10, quote_id: 'q' }
  d.purchases = [order]
  d.quotes = [
    { id: 'q', price: 15 },
    { id: 'other', price: 99 },
  ]
  const budget = () => projectBudgets(d).get('a')
  assert.equal(budget().remaining, 13985)
  assert.equal(budget().unbilled, 5000)
  order.status = 'ordered'
  assert.equal(budget().committed, 15000)
  assert.equal(budget().remaining, -1015)
  assert.equal(projectBudgets(d).get('b').remaining, 20000)
  Object.assign(order, { status: 'delivered', received: 9 })
  assert.equal(budget().remaining, 485)
  Object.assign(order, {
    status: 'invoiced',
    billed_date: '2026-02-01',
    billed_qty: 9.5,
    billed_price: 16,
  })
  assert.equal(budget().committed, 0)
  assert.equal(budget().unpaid, 15200)
  assert.equal(budget().remaining, -1215)
  order.status = 'paid'
  assert.equal(budget().remaining, -1215)
  assert.equal(budget().unpaid, 0)
  assert.equal(lineBani(1.005, 1), 101)
})

test('material risk uses the task date, delivery stage and received quantity', () => {
  const task = { deadline: '2026-04-04', status: 'open', purchase_id: 'material' }
  const order = { needed: '2026-04-03', status: 'requested', quantity: 2.1, unit: 'm' }
  const risk = () => materialRisk(task, order, new Date(2026, 3, 1, 13))
  assert.match(risk(), /necomandat/)
  task.deadline = '2026-04-15'
  assert.equal(risk(), '')
  order.needed = '2026-04-16'
  assert.match(risk(), /depășește/)
  order.status = 'rejected'
  assert.match(risk(), /respinsă/)
  Object.assign(order, { status: 'ordered', needed: '2026-03-30' })
  assert.match(risk(), /depășit/)
  Object.assign(order, { status: 'delivered', received: 2 })
  assert.match(risk(), /2 din 2,1 m/)
  order.received = 2.1
  assert.equal(risk(), '')
  task.status = 'review'
  order.received = 1
  assert.equal(risk(), '')
})
