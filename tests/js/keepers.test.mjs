// 0.2 keepers: what the page offers to keep, and how the list reads.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FILTER_FROM, MAX_KEEPER, countLine, dayLabel, filterKeepers, fromLine, groupByMonth, keepable, monthLabel } from '../../desktop/src/keepers.js'

const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime() / 1000 // local noon, so the zone never moves the day
const K = (id, text, created, piece_title = '') => ({ id, text, created, piece_title })

test('a selection is keepable when it has some words and is not a page', () => {
  assert.equal(keepable('The room counts everyone else.').ok, true)
  assert.equal(keepable('  \n ').ok, false)
  assert.equal(keepable('Hello').ok, false)
  assert.match(keepable('Two words').why, /whole sentence/)
  const long = keepable(`${'word '.repeat(300)}`)
  assert.equal(long.ok, false); assert.match(long.why, /1,200 characters/)
  assert.equal(keepable('x '.repeat(10).trim()).ok, true)
  assert.equal(MAX_KEEPER, 1200)
})

test('the list is cut into months, newest first, and says where each came from', () => {
  const list = [K('a', 'One.', at(2026, 12, 3), 'Council letter'), K('b', 'Two.', at(2026, 12, 1)), K('c', 'Three.', at(2026, 11, 20), 'Op-ed')]
  const groups = groupByMonth(list)
  assert.deepEqual(groups.map(g => [g.label, g.items.map(k => k.id)]), [['December 2026', ['a', 'b']], ['November 2026', ['c']]])
  assert.equal(monthLabel(at(2026, 1, 15)), 'January 2026')
  assert.equal(dayLabel(at(2026, 12, 3)), 'Dec 3')
  assert.equal(fromLine(list[0]), 'From Council letter, Dec 3')
  assert.equal(fromLine(list[1]), 'Dec 1')
  assert.equal(monthLabel('nonsense'), 'Earlier')
  assert.deepEqual(groupByMonth([]), [])
})

test('the filter wants every word, in the sentence or the name of its piece', () => {
  const list = [K('a', 'The room counts everyone else.', 1, 'Council letter'), K('b', 'Bring the receipts.', 2, 'Op-ed'), K('c', 'A harbor froze.', 3)]
  assert.deepEqual(filterKeepers(list, 'ROOM').map(k => k.id), ['a'])
  assert.deepEqual(filterKeepers(list, 'op-ed receipts').map(k => k.id), ['b'])
  assert.deepEqual(filterKeepers(list, 'room receipts'), [])
  assert.equal(filterKeepers(list, '  ').length, 3)
  assert.equal(FILTER_FROM, 8)
})

test('the count reads as a sentence', () => {
  assert.equal(countLine(1), 'One sentence kept')
  assert.equal(countLine(0), '0 sentences kept')
  assert.equal(countLine(1204), '1,204 sentences kept')
})

test('copy and craft floors in the keepers files', () => {
  for (const f of ['keepers.js', 'keepers.jsx']) {
    const src = readFileSync(new URL(`../../desktop/src/${f}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')
    for (const b of [/on this computer/i, /no model/i, /tokens/i, /Coming/, /\.\.\.(?![\w(\[{])/, /…/]) assert.doesNotMatch(src, b, f)
    assert.doesNotMatch(src, /\p{Extended_Pictographic}/u, `${f}: emoji`)
    assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, `${f}: hex color`)
    for (const m of src.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(Number(m[1]) >= 12.5, `${f}: font-size ${m[1]}px`)
    for (const m of src.matchAll(/border-radius:\s*([^;}]+)/g)) assert.match(m[1], /var\(--cl-radius\)|^2px$|^1px$/, `${f}: radius ${m[1]}`)
  }
})
