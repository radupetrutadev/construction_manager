import test from 'node:test'
import assert from 'node:assert/strict'
import { amounts, estimateCost, forecast } from '../src/commercial.ts'
import { conflicts, dayDistance, shiftDay, materialRisk } from '../src/planning.ts'

test('estimates round per line before VAT and keep costs separate', () => {
  const line = { quantity: 1.005, cost: 21, price: 31 }
  assert.deepEqual(amounts([line, line], 10), { net: 6232, tax: 623, gross: 6855 })
  assert.equal(estimateCost([line, line]), 4222)
})
test('profit excludes pending changes and avoids counting open orders twice', () => {
  const p = { id: 'a', progress: 50, contract_value: 100 }
  const b = { expenses: 7000, committed: 1000, limit: 9000 }
  const changes = ['accepted', 'done', 'billed', 'proposed', 'declined'].map((status) => ({
    project_id: 'a',
    amount: 10,
    status,
  }))
  changes.push({ project_id: 'b', amount: 500, status: 'accepted' })
  const f = forecast(p, b, changes)
  assert.equal(f.revenue, 13000)
  assert.equal(f.cost, 14000)
  assert.equal(f.remaining, 6000)
  assert.equal(f.profit, -1000)
  assert.equal(forecast({ ...p, progress: 0 }, b, changes).cost, 9000)
  assert.equal(forecast({ ...p, progress: 100 }, b, changes).cost, 8000)
  assert.equal(forecast({ ...p, remaining_cost: 0 }, b, changes).profit, 5000)
  assert.equal(forecast({ ...p, remaining_cost: 12.34 }, b, changes).cost, 9234)
  assert.equal(forecast({ ...p, contract_value: null }, b, changes), null)
  assert.equal(forecast(p, { ...b, missingPrice: true }, changes), null)
})
test('inclusive task overlaps across sites, milestones and calendar days', () => {
  const a = {
    id: 'a',
    project_id: 'a',
    assignee: 'Dana',
    status: 'working',
    start_day: '2026-03-26',
    deadline: '2026-03-30',
  }
  const b = {
    ...a,
    id: 'b',
    project_id: 'b',
    start_day: null,
    deadline: '2026-03-30',
    assignee: ' DANA  ',
  }
  const c = { ...b, id: 'c', deadline: '2026-03-31' }
  const d = { ...a, id: 'd', status: 'closed' }
  const collisions = conflicts([b, c, d, a])
  assert.equal(collisions.size, 2)
  assert.equal(collisions.get('a'), b)
  assert.equal(shiftDay(a.start_day, 4), a.deadline)
  assert.equal(dayDistance(a.start_day, a.deadline), 4)
  assert.match(materialRisk({ ...a, purchase_id: 'x' }, { needed: '2026-03-27' }), /începerea/)
})
