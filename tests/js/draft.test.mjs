// 0.2 Draft first: the desk row, the words the page and the backend both say, and the state kept for the first screen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { COPY, ICON, allCopy, deskRows } from '../../desktop/src/surfaces.js'
import { packBoot, readBoot } from '../../desktop/src/boot.js'

test('Draft first is a desk row only when the room can start it, just above the Quick check', () => {
  assert.equal(deskRows({}).some(r => r.id === 'draft'), false)
  const ids = deskRows({ canDraft: true, canTalk: true, methodCount: 159 }).map(r => r.id)
  assert.deepEqual(ids.slice(-2), ['draft', 'quick'])
  const row = deskRows({ canDraft: true }).find(r => r.id === 'draft')
  assert.equal(row.label, 'Draft first')
  assert.ok(ICON[row.icon])
  assert.ok(ICON.keep)
})

test('the drafting words are plain, and the page and the backend refuse with the same sentence', () => {
  const py = readFileSync(new URL('../../dashboard/plugin_api.py', import.meta.url), 'utf8')
  assert.ok(py.includes(`DRAFTING_NOW = "${COPY.draft.notice}"`), 'the page and plugin_api.py must say the same thing')
  assert.equal(COPY.draft.done, "I'm done")
  assert.match(COPY.draft.notice, /Press I'm done/)
  for (const s of allCopy(COPY.draft)) { assert.doesNotMatch(s, /\.\.\.|…|\p{Extended_Pictographic}/u, s); assert.ok(s.length < 200, s) }
})

test('whether a piece is being drafted survives on the first screen', () => {
  const packed = packBoot({ current: { id: 'a', title: 'Letter', body: 'Words.', drafting: true }, pieces: [], trash: 0, settings: {} })
  assert.equal(packed.current.drafting, true)
  assert.equal(readBoot(JSON.stringify(packed)).current.drafting, true)
  assert.equal(packBoot({ current: { id: 'a', title: 'Letter', body: 'Words.', drafting: 'yes' }, pieces: [] }).current.drafting, undefined)
})

test('the page keeps the editor out while drafting: every way in checks the flag', () => {
  const room = readFileSync(new URL('../../desktop/src/room.jsx', import.meta.url), 'utf8')
  for (const fn of ['quickCheck()', 'quickCheckPassage(start, end)', 'runTarget(t, opts)', 'openAsk()', 'lookWord(start, end, opts)']) {
    const at = room.indexOf(`function ${fn}`) >= 0 ? room.indexOf(`function ${fn}`) : room.indexOf(`async function ${fn}`)
    assert.ok(at > 0, fn)
    assert.match(room.slice(at, at + 260), /isDrafting\(\)/, `${fn} must stop while drafting`)
  }
})
