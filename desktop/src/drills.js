// Practice drills: the plain checks behind them. Every drill is feedback the room already gives (the Quick check, the
// sentences, the main words of a passage) turned into an exercise, so none of this needs a model and none of it
// leaves the page. No imports from the page, so node tests load this file directly.
//
// The drills are described here in our own words. They borrow methods that are old and public (saying it in half the
// words, Benjamin Franklin's way of learning from a model, growing an idea from a sentence to a page and back), not
// any product's text.
import { instantRead, sentences } from './quick-check.js'
import { paragraphs, plural, wordCount } from './text.js'

export const DRILLS = [
  {
    id: 'half',
    name: 'Half the length',
    blurb: 'Take the paragraph your Quick check likes least and say the same thing in half the words. Afterwards you see what the check finds now, and which of the main words made it through.',
  },
  {
    id: 'franklin',
    name: 'Rebuild a model',
    blurb: "Benjamin Franklin's way of learning from a writer. Pick a passage you admire and jot a few notes on what each sentence does. Hide the passage, write it again from your notes, then lay the two side by side.",
  },
  {
    id: 'ladder',
    name: 'Sentence, paragraph, page',
    blurb: 'Write one idea as a sentence, open it out to a paragraph and then a page, then squeeze it back to a paragraph and a sentence. What is left at the end is the idea.',
  },
]

// A paragraph is worth practicing on from this many words.
export const MIN_PARAGRAPH = 25

// Short words and the words that carry no subject. A word that is not in this list and has four or more letters counts
// as a main word of its passage.
const STOP = new Set(('about above after again against all also although always among and any are because been before being below between both but can could did does doing down during each ' +
  'either else even ever every few for from further had has have having her here hers herself him himself his how however into its itself just least less like made make many may might more most much must ' +
  'myself neither never nor not now off often once one only onto other others ought our ours ourselves out over own perhaps quite rather said same shall she should since some such than that the their theirs them ' +
  'themselves then there these they this those though through thus too under until upon very was were what when whenever where whether which while who whom whose why will with within without would yet you your ' +
  'yours yourself yourselves still really actually basically get gets got going gone let lets way ways thing things something anything everything nothing').split(' '))

// A light stem, so "walked", "walks" and "walking" meet. It is only ever used to compare words in one piece of writing.
export function stem(word) {
  let w = String(word || '').toLowerCase().replace(/[’']s$/, '')
  if (w.length > 5 && w.endsWith('ies')) return `${w.slice(0, -3)}y`
  if (w.length > 6 && w.endsWith('ing')) w = w.slice(0, -3)
  else if (w.length > 5 && w.endsWith('ed')) w = w.slice(0, -2)
  else if (w.length > 5 && w.endsWith('es')) w = w.slice(0, -2)
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1)
  if (w.length > 3 && /([^aeiou])\1$/.test(w)) w = w.slice(0, -1) // "stopped" -> "stopp" -> "stop"
  return w
}

// The main words of a passage in the order they first appear: [{ stem, word }], each stem once.
export function mainWords(text) {
  const seen = new Set(), out = []
  for (const m of String(text || '').matchAll(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu)) {
    const word = m[0].replace(/^[-'’]+|[-'’]+$/g, '')
    if (word.length < 4 || STOP.has(word.toLowerCase()) || /^\d+$/.test(word)) continue
    const s = stem(word)
    if (seen.has(s)) continue
    seen.add(s); out.push({ stem: s, word: word.toLowerCase() })
  }
  return out
}

const sentenceTexts = text => sentences(String(text || '')).map(s => String(text).slice(s.start, s.end)).filter(s => /\S/.test(s))
const words = text => String(text || '').trim().split(/\s+/).filter(Boolean).length

// ------------------------------------------------------------- half length --
// The paragraphs of a piece, the ones the Quick check likes least first: most notes for their length, with a long
// sentence counting as a note. Paragraphs under MIN_PARAGRAPH words are left out. With no notes anywhere, the longest
// paragraphs lead, so the drill always has something to work on.
export function weakParagraphs(body, { min = MIN_PARAGRAPH, limit = 8 } = {}) {
  const text = String(body || '')
  const list = []
  for (const p of paragraphs(text)) {
    if (p.words < min) continue
    const part = text.slice(p.start, p.end)
    const notes = instantRead(part).findings.length
    const longest = Math.max(0, ...sentenceTexts(part).map(words))
    const reasons = []
    if (notes) reasons.push(notes === 1 ? 'The Quick check has one note here.' : `The Quick check has ${notes} notes here.`)
    if (longest > 30) reasons.push(`One sentence runs ${longest} words.`)
    if (!reasons.length) reasons.push(p.words >= 100 ? 'No notes, but it is one of your longer paragraphs.' : 'No notes. It is a fair place to practice.')
    list.push({ start: p.start, end: p.end, text: part, words: p.words, notes, longest, reasons, score: (notes * 12 + (longest > 30 ? longest - 30 : 0)) / p.words * 100 + p.words / 400 })
  }
  list.sort((a, b) => b.score - a.score || a.start - b.start)
  return list.slice(0, limit).map(({ score, ...rest }) => rest) // eslint-disable-line no-unused-vars
}

// How a rewrite compares with its original: against the half-length limit, what the Quick check finds before and
// after, and which of the original's main words are still there. Nothing here says the rewrite is good; it says what
// changed.
export function halfCheck(original, mine) {
  const was = words(original), now = words(mine)
  const limit = Math.floor(was / 2)
  const keep = new Set(mainWords(mine).map(w => w.stem))
  const main = mainWords(original)
  const longest = Math.max(0, ...sentenceTexts(mine).map(words))
  return {
    originalWords: was, mineWords: now, limit,
    within: now > 0 && now <= limit, over: Math.max(0, now - limit),
    before: instantRead(original).findings.length, after: instantRead(mine).findings.length,
    mainCount: main.length,
    kept: main.filter(w => keep.has(w.stem)).map(w => w.word),
    left: main.filter(w => !keep.has(w.stem)).map(w => w.word),
    longest,
  }
}

export function halfLine(r) {
  if (!r.mineWords) return 'Nothing written yet.'
  const size = r.within ? `${plural(r.mineWords, 'word', 'words')}, inside the limit of ${r.limit}.` : `${plural(r.mineWords, 'word', 'words')}. The limit is ${r.limit}, so ${r.over} to go.`
  const found = r.after === r.before ? `The Quick check finds ${r.after === 1 ? 'one note' : `${r.after} notes`}, as before.` : `The Quick check went from ${r.before} ${r.before === 1 ? 'note' : 'notes'} to ${r.after}.`
  return `${size} ${found} ${r.kept.length} of the ${r.mainCount} main words are still there.`
}

// ---------------------------------------------------------------- franklin --
const jaccard = (a, b) => {
  if (!a.size || !b.size) return 0
  let both = 0
  for (const x of a) if (b.has(x)) both++
  return both / (a.size + b.size - both)
}

// Pairs each sentence of the model with the sentence of the rebuild that carries the most of its main words; a
// sentence is used once. Unmatched sentences pair with null. Also the rebuild's sentences that matched nothing.
export function pairSentences(model, mine) {
  const a = sentenceTexts(model), b = sentenceTexts(mine)
  const sa = a.map(s => new Set(mainWords(s).map(w => w.stem))), sb = b.map(s => new Set(mainWords(s).map(w => w.stem)))
  const scored = []
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const score = jaccard(sa[i], sb[j])
    if (score >= 0.12) scored.push({ i, j, score })
  }
  scored.sort((x, y) => y.score - x.score || x.i - y.i || x.j - y.j)
  const takenA = new Set(), takenB = new Set(), match = new Map()
  for (const s of scored) {
    if (takenA.has(s.i) || takenB.has(s.j)) continue
    takenA.add(s.i); takenB.add(s.j); match.set(s.i, s)
  }
  return {
    pairs: a.map((model, i) => ({ model, mine: match.has(i) ? b[match.get(i).j] : null, score: match.has(i) ? Math.round(match.get(i).score * 100) / 100 : 0 })),
    extra: b.filter((_, j) => !takenB.has(j)),
  }
}

export function franklinReport(model, mine) {
  const { pairs, extra } = pairSentences(model, mine)
  const a = mainWords(model), b = mainWords(mine)
  const inMine = new Set(b.map(w => w.stem)), inModel = new Set(a.map(w => w.stem))
  const am = sentenceTexts(model).map(words), bm = sentenceTexts(mine).map(words)
  const avg = list => (list.length ? Math.round(list.reduce((x, y) => x + y, 0) / list.length) : 0)
  return {
    pairs, extra,
    modelWords: words(model), mineWords: words(mine),
    modelSentences: am.length, mineSentences: bm.length,
    modelAverage: avg(am), mineAverage: avg(bm),
    mainCount: a.length,
    shared: a.filter(w => inMine.has(w.stem)).map(w => w.word),
    missing: a.filter(w => !inMine.has(w.stem)).map(w => w.word),
    added: b.filter(w => !inModel.has(w.stem)).map(w => w.word),
  }
}

export function franklinLine(r) {
  if (!r.mineWords) return 'Nothing written yet.'
  return `Your rebuild uses ${r.shared.length} of the passage's ${r.mainCount} main words, in ${r.mineSentences === 1 ? 'one sentence' : `${r.mineSentences} sentences`} against its ${r.modelSentences}. ` +
    `Its sentences average ${r.modelAverage} words; yours average ${r.mineAverage}.`
}

// ------------------------------------------------------------------ ladder --
export const LADDER = [
  { id: 'sentence', name: 'One sentence', min: 8, max: 35, ask: 'Say the whole idea in one sentence.' },
  { id: 'paragraph', name: 'One paragraph', min: 60, max: 160, ask: 'Open that sentence out into a paragraph. Add what a reader needs to believe it.' },
  { id: 'page', name: 'One page', min: 250, max: 500, ask: 'Open the paragraph out into a page. Give it an example, a reason, and what follows from it.' },
  { id: 'paragraph-back', name: 'Back to a paragraph', min: 60, max: 160, ask: 'Squeeze the page into one paragraph. Keep only what carries the idea.' },
  { id: 'sentence-back', name: 'Back to a sentence', min: 8, max: 35, ask: 'Squeeze the paragraph into one sentence.' },
]

// How a step's words sit against its range. A range is a guide: the writer can go on whether or not it fits.
export function stageCheck(id, text) {
  const stage = LADDER.find(s => s.id === id)
  if (!stage) return { words: 0, state: 'fits', line: '' }
  const n = wordCount(text)
  const state = !n ? 'empty' : n < stage.min ? 'short' : n > stage.max ? 'long' : 'fits'
  const range = `${stage.min} to ${stage.max} words`
  const line = state === 'empty' ? `Aim for ${range}.`
    : state === 'fits' ? `${n} words. That is inside ${range}.`
      : state === 'short' ? `${n} words. Aim for ${range}; ${stage.min - n} more would reach it.`
        : `${n} words. Aim for ${range}; ${n - stage.max} fewer would reach it.`
  return { words: n, state, line }
}

// What the trip did to the idea: the main words of the first sentence that the last sentence still holds, the ones
// it lost, and the ones the squeeze brought in that the first sentence never had.
export function ladderReport(first, last) {
  const a = mainWords(first), b = mainWords(last)
  const inLast = new Set(b.map(w => w.stem)), inFirst = new Set(a.map(w => w.stem))
  return {
    firstWords: words(first), lastWords: words(last), mainCount: a.length,
    held: a.filter(w => inLast.has(w.stem)).map(w => w.word),
    lost: a.filter(w => !inLast.has(w.stem)).map(w => w.word),
    brought: b.filter(w => !inFirst.has(w.stem)).map(w => w.word),
  }
}

export function ladderLine(r) {
  if (!r.lastWords) return 'Nothing written yet.'
  if (!r.mainCount) return `Your first sentence ran ${r.firstWords} words and your last runs ${r.lastWords}.`
  return `Your last sentence holds ${r.held.length} of the ${r.mainCount} main words from your first${r.brought.length ? ` and brings in ${r.brought.length} new ${r.brought.length === 1 ? 'one' : 'ones'}` : ''}.`
}

// The line a finished drill leaves in the list.
export function summaryLine(kind, data) {
  const d = data || {}
  if (kind === 'half') return halfLine(halfCheck(d.original || '', d.mine || ''))
  if (kind === 'franklin') return franklinLine(franklinReport(d.passage || '', d.mine || ''))
  if (kind === 'ladder') return ladderLine(ladderReport(d.sentence || '', d['sentence-back'] || ''))
  return ''
}

// The first words of a passage, for a list.
export function glimpse(text, n = 9) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ')
}
