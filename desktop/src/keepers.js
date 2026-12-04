// Keepers: the plain helpers behind the sheet that lists the sentences a writer is proud of. No imports from the page,
// so node tests load this file directly. The backend (store.py) holds the sentences; this file only decides what the
// page offers to keep and how the list reads.

export const MAX_KEEPER = 1200 // the backend's limit, in characters

// Whether a selection is a sentence worth keeping: some words, not a page. The reason is a sentence the sheet can show.
export function keepable(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim()
  if (!t) return { ok: false, why: 'Select a sentence first, then keep it.' }
  if (t.split(' ').length < 3) return { ok: false, why: 'Keep a whole sentence, not a word or two.' }
  if (t.length > MAX_KEEPER) return { ok: false, why: `Keep a sentence or two. A kept line holds at most ${MAX_KEEPER.toLocaleString('en-US')} characters.` }
  return { ok: true, why: '' }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function monthLabel(seconds) {
  const d = new Date(Number(seconds) * 1000)
  return Number.isNaN(d.getTime()) ? 'Earlier' : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function dayLabel(seconds) {
  const d = new Date(Number(seconds) * 1000)
  return Number.isNaN(d.getTime()) ? '' : `${SHORT[d.getMonth()]} ${d.getDate()}`
}

// Where a kept sentence came from, and when: "From Council letter, Dec 3". A sentence typed into the list, or kept from
// a piece since deleted, has no title, so it shows its date alone.
export function fromLine(k) {
  const day = dayLabel(k && k.created)
  const title = k && k.piece_title ? `From ${k.piece_title}` : ''
  return [title, day].filter(Boolean).join(', ')
}

// The list in the order it came (newest first), cut into months.
export function groupByMonth(keepers) {
  const out = []
  for (const k of keepers || []) {
    const label = monthLabel(k.created)
    const last = out[out.length - 1]
    if (last && last.label === label) last.items.push(k)
    else out.push({ label, items: [k] })
  }
  return out
}

// Every word the writer types must be in the sentence or the name of the piece it came from.
export function filterKeepers(keepers, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return keepers || []
  return (keepers || []).filter(k => { const hay = `${k.text} ${k.piece_title || ''}`.toLowerCase(); return words.every(w => hay.includes(w)) })
}

// Shown above the list once there are enough to lose track of.
export const FILTER_FROM = 8

export function countLine(n) {
  return n === 1 ? 'One sentence kept' : `${n.toLocaleString('en-US')} sentences kept`
}
