// 0.2 practice drills: the checks behind Half the length, Rebuild a model and Sentence, paragraph, page.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  DRILLS, LADDER, MIN_PARAGRAPH, franklinLine, franklinReport, glimpse, halfCheck, halfLine, ladderLine, ladderReport, mainWords,
  pairSentences, stageCheck, stem, summaryLine, weakParagraphs,
} from '../../desktop/src/drills.js'

const read = f => readFileSync(new URL(`../../desktop/src/${f}`, import.meta.url), 'utf8')

const PIECE = [
  'The budget memo calls it a modest efficiency. In the basement of the county building, three clerks lost their desks, and nobody told the commissioners until the paperwork was already signed and filed.',
  '',
  'It is worth noting that the board basically met twice. Very few people came.',
  '',
  'Rosa Delgado has worked the records window for nineteen years. She knows which drawer sticks, which form the state keeps changing, and which neighbors come in only to be told someone remembers them.',
].join('\n')

test('main words skip the short and the common, keep the first form, and meet across endings', () => {
  assert.deepEqual(mainWords('The clerks walked and the clerk walks: walking is what clerks do.').map(w => w.word), ['clerks', 'walked'])
  assert.equal(stem('Walked'), 'walk'); assert.equal(stem('stopped'), 'stop'); assert.equal(stem('boundaries'), 'boundary')
  assert.deepEqual(mainWords('Cats and the 2024 budget'), [{ stem: 'cat', word: 'cats' }, { stem: 'budget', word: 'budget' }])
  assert.deepEqual(mainWords(''), [])
})

test('weak paragraphs: short ones are left out, the ones with the most notes lead, and each carries its reasons', () => {
  const list = weakParagraphs(PIECE)
  assert.equal(list.length, 2) // the middle paragraph is under 25 words
  assert.equal(list.every(p => p.words >= MIN_PARAGRAPH), true)
  assert.equal(PIECE.slice(list[0].start, list[0].end), list[0].text)
  assert.ok(list[0].reasons.length >= 1)
  assert.deepEqual(weakParagraphs('One short line.'), [])
  assert.deepEqual(weakParagraphs(''), [])
  // With no notes anywhere the longest paragraph leads and the reason says so in plain words.
  const clean = ['Rosa works the window, and she knows each drawer by its sound and each neighbor by the way they ask a question. That is the job.', '', 'The commissioners meet on Tuesdays in a room with a bad clock, and every month someone brings a plate of something to share with the whole board.'].join('\n')
  const c = weakParagraphs(clean)
  assert.equal(c[0].notes, 0)
  assert.match(c[0].reasons[0], /No notes/)
})

test('the paragraph with the notes is found first', () => {
  const list = weakParagraphs(PIECE, { min: 10 })
  assert.match(list[0].text, /modest efficiency|worth noting/)
  assert.ok(list[0].notes >= 1)
})

test('half the length: the limit is half the words, rounded down, and before and after come from the Quick check', () => {
  const original = 'It is worth noting that the board basically met twice, and the commissioners basically said nothing at all about it.'
  const r = halfCheck(original, 'The board met twice. The commissioners said nothing.')
  assert.equal(r.originalWords, 20)
  assert.equal(r.limit, 10)
  assert.equal(r.mineWords, 8)
  assert.equal(r.within, true)
  assert.equal(r.over, 0)
  assert.ok(r.before >= 2)
  assert.equal(r.after, 0)
  assert.ok(r.kept.includes('board') && r.kept.includes('twice') && r.kept.includes('commissioners'))
  assert.equal(r.left.includes('basically'), false) // a filler word is never one of the main words
})

test('half the length: over the limit says by how much; empty is not a pass', () => {
  const original = 'One two three four five six seven eight nine ten eleven twelve.'
  const over = halfCheck(original, 'One two three four five six seven.')
  assert.equal(over.limit, 6)
  assert.equal(over.within, false)
  assert.equal(over.over, 1)
  assert.match(halfLine(over), /The limit is 6, so 1 to go/)
  assert.equal(halfCheck(original, '').within, false)
  assert.equal(halfLine(halfCheck(original, '')), 'Nothing written yet.')
  assert.match(halfLine(halfCheck('It is worth noting that this is very good. Very good indeed.', 'Good.')), /^1 word, inside the limit of 6/)
})

test('pairing sentences: each model sentence meets its closest rebuild once, and the rest are listed', () => {
  const model = 'The harbor froze before the fishing fleet came home. Wives waited on the breakwater with lanterns. Nobody spoke of the empty slips.'
  const mine = 'Wives carried lanterns out to the breakwater and waited. The harbor froze early. The fleet was late coming home to the frozen harbor. The priest said a prayer.'
  const { pairs, extra } = pairSentences(model, mine)
  assert.equal(pairs.length, 3)
  assert.match(pairs[1].mine, /Wives carried lanterns/)
  assert.ok(pairs[0].mine && /harbor/.test(pairs[0].mine))
  assert.equal(pairs[2].mine, null) // nothing in the rebuild is about the empty slips
  assert.ok(extra.some(s => /priest/.test(s)))
  // a rebuild sentence is never matched twice
  assert.equal(new Set(pairs.filter(p => p.mine).map(p => p.mine)).size, pairs.filter(p => p.mine).length)
})

test('the franklin report counts words shared, missing and added, and sentence lengths', () => {
  const model = 'The harbor froze before the fishing fleet came home. Wives waited on the breakwater with lanterns.'
  const mine = 'The harbor froze. Wives waited with lanterns, and the priest prayed.'
  const r = franklinReport(model, mine)
  assert.equal(r.modelSentences, 2); assert.equal(r.mineSentences, 2)
  assert.ok(r.shared.includes('harbor') && r.shared.includes('lanterns'))
  assert.ok(r.missing.includes('fishing') && r.missing.includes('breakwater'))
  assert.ok(r.added.includes('priest'))
  assert.equal(r.modelWords, 16)
  assert.match(franklinLine(r), /uses \d+ of the passage's \d+ main words, in 2 sentences against its 2/)
  assert.equal(franklinLine(franklinReport(model, '')), 'Nothing written yet.')
  assert.match(franklinLine(franklinReport(model, 'Frozen harbor.')), /in one sentence against its 2/)
})

test('the ladder has five steps in order and each step has a range and a plain ask', () => {
  assert.deepEqual(LADDER.map(s => s.id), ['sentence', 'paragraph', 'page', 'paragraph-back', 'sentence-back'])
  for (const s of LADDER) { assert.ok(s.min < s.max); assert.ok(s.ask.length > 20); assert.match(s.ask, /[.]$/) }
})

test('a step says where its words sit against its range, and the writer can go on regardless', () => {
  assert.equal(stageCheck('sentence', '').state, 'empty')
  assert.equal(stageCheck('sentence', 'Count the room before you count the budget.').state, 'fits')
  const short = stageCheck('paragraph', 'Too short.')
  assert.equal(short.state, 'short'); assert.match(short.line, /Aim for 60 to 160 words; 58 more would reach it/)
  const long = stageCheck('sentence', 'word '.repeat(50))
  assert.equal(long.state, 'long'); assert.match(long.line, /15 fewer would reach it/)
  assert.equal(stageCheck('nope', 'x').line, '')
})

test('the ladder report compares the first sentence with the last', () => {
  const r = ladderReport('Small county offices hold the memory of their neighbors.', 'County clerks remember neighbors, which no budget counts.')
  assert.ok(r.held.includes('county') && r.held.includes('neighbors'))
  assert.ok(r.lost.includes('offices') && r.lost.includes('memory'))
  assert.ok(r.brought.includes('clerks') && r.brought.includes('budget'))
  assert.match(ladderLine(r), /holds 2 of the 6 main words from your first and brings in \d+ new ones/)
  assert.equal(ladderLine(ladderReport('A line.', '')), 'Nothing written yet.')
})

test('the summary line a finished drill leaves comes from its own words', () => {
  assert.match(summaryLine('half', { original: 'One two three four five six seven eight.', mine: 'One two three four.' }), /inside the limit of 4/)
  assert.match(summaryLine('franklin', { passage: 'The harbor froze early.', mine: 'The harbor froze.' }), /main words/)
  assert.match(summaryLine('ladder', { sentence: 'County clerks remember neighbors.', 'sentence-back': 'Clerks remember.' }), /main words from your first/)
  assert.equal(summaryLine('other', {}), '')
  assert.equal(glimpse('One two three four five six seven eight nine ten eleven'), 'One two three four five six seven eight nine')
})

test('three drills, described in our own words, none of them copied', () => {
  assert.deepEqual(DRILLS.map(d => d.id), ['half', 'franklin', 'ladder'])
  for (const d of DRILLS) { assert.ok(d.name.length < 40); assert.ok(d.blurb.length > 60 && d.blurb.length < 330) }
})

test('copy and craft floors in the practice files: no banned words, no ellipsis, no emoji, no hex, nothing under 12.5 px', () => {
  for (const f of ['drills.js', 'practice.jsx']) {
    const src = read(f).replace(/^\s*\/\/.*$/gm, '')
    for (const b of [/on this computer/i, /no model/i, /tokens/i, /no credits/i, /no keys/i, /Coming/, /\.\.\.(?![\w(\[{])/, /…/]) assert.doesNotMatch(src, b, f)
    assert.doesNotMatch(src, /\p{Extended_Pictographic}/u, `${f}: emoji`)
    assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, `${f}: hex color`)
    for (const m of src.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(Number(m[1]) >= 12.5, `${f}: font-size ${m[1]}px`)
    for (const m of src.matchAll(/border-radius:\s*([^;}]+)/g)) assert.match(m[1], /var\(--cl-radius\)|^2px$|^1px$/, `${f}: radius ${m[1]}`)
  }
})
