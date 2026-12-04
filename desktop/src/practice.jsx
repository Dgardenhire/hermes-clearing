// @jsxRuntime automatic
// Practice: three short drills that turn the room's own feedback into exercises. Half the length (the Quick check before
// and after), Rebuild a model (Franklin's way of learning from a passage), and Sentence, paragraph, page (an idea grown
// and squeezed back). The checks are in drills.js and run in the page; nothing here goes to a model. A drill saves as the
// writer goes and can be picked up later from the list on the first screen of the sheet. The room passes `io` (its
// rest and post helpers and the plain-words error reader), so this file never touches the network itself.
import { useEffect, useMemo, useRef, useState } from 'react'
import { DRILLS, LADDER, MIN_PARAGRAPH, franklinLine, franklinReport, glimpse, halfCheck, halfLine, ladderLine, ladderReport, stageCheck, summaryLine, weakParagraphs } from './drills.js'
import { paragraphs, plural, timeAgo, wordCount } from './text.js'

const DONE = { half: 'result', franklin: 'compare', ladder: 'compare' } // the step a drill is finished on
const NAME = Object.fromEntries(DRILLS.map(d => [d.id, d.name]))
const MAX_PASSAGE = 500 // words a model passage may run
const hasWords = data => Object.entries(data || {}).some(([k, v]) => k !== 'step' && k !== 'summary' && typeof v === 'string' && v.trim())
const list = items => (items && items.length ? items.join(', ') : 'none')

// A drill's saved record: made on the first words, updated as the writer goes (after a pause, and on each step), and
// marked done when it reaches its last step. One save at a time, so a fast writer never makes two records.
function useDrill(io, kind, start, pieceId) {
  const [id, setId] = useState(start.id || null)
  const [data, setData] = useState(start.data)
  const [saved, setSaved] = useState(null) // null | saving | saved | error
  const [err, setErr] = useState(null)
  const now = useRef({ id: start.id || null, data: start.data })
  const dirty = useRef(false)
  const chain = useRef(Promise.resolve())

  const persist = () => {
    chain.current = chain.current.then(async () => {
      const cur = now.current.id, d0 = now.current.data
      const done = d0.step === DONE[kind]
      const d = done ? { ...d0, summary: summaryLine(kind, d0) } : d0
      const status = done ? 'done' : 'open'
      setSaved('saving')
      try {
        const r = cur ? await io.post(`/drills/${cur}`, { status, data: d }) : await io.post('/drills', { kind, status, data: d, piece_id: pieceId })
        now.current.id = r.id; setId(r.id); dirty.current = false; setSaved('saved'); setErr(null)
      } catch (e) { setSaved('error'); setErr(io.errorOf(e).detail) }
    })
    return chain.current
  }
  // Change some fields; with `go`, save them now (a step change), else after a pause in typing.
  const set = (patch, go) => {
    now.current.data = { ...now.current.data, ...patch }
    dirty.current = true
    setData(now.current.data)
    return go ? persist() : null
  }
  useEffect(() => {
    if (!dirty.current || !hasWords(data)) return undefined
    const t = setTimeout(persist, 1800)
    return () => clearTimeout(t)
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (dirty.current && hasWords(now.current.data)) persist() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return { id, data, set, saved, err }
}

function Frame({ kind, saved, err, onBack, children }) {
  return (
    <div className="cl-sheet cl-prac" role="dialog" aria-label={NAME[kind]}>
      <h2>{NAME[kind]}</h2>
      {children}
      {err ? <p className="cl-status" role="status"><span>{err}</span></p> : null}
      <div className="cl-row cl-prac-foot">
        <button className="cl-btn" data-v="ghost" onClick={onBack}>Back to practice</button>
        <span className="cl-prac-saved" role="status">{saved === 'saving' ? 'Saving' : saved === 'saved' ? 'Saved. You can come back to this.' : ''}</span>
      </div>
    </div>
  )
}

const Quote = ({ children, label }) => <blockquote className="cl-prac-quote" aria-label={label}>{children}</blockquote>
const Area = ({ value, onChange, label, placeholder, rows = 6 }) => (
  <textarea className="cl-field-input cl-pastebox cl-prac-area" rows={rows} value={value || ''} aria-label={label} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
)

// ------------------------------------------------------------- half length --
function HalfDrill({ io, start, piece, body, onBack, onUse }) {
  const pieceId = piece && !piece.local && !piece.cached ? piece.id : undefined
  const d = useDrill(io, 'half', start || { data: { step: 'pick' } }, pieceId)
  const [at, setAt] = useState(0)
  const [own, setOwn] = useState(false)
  const [pasted, setPasted] = useState('')
  const [used, setUsed] = useState(null)
  const cands = useMemo(() => weakParagraphs(body || ''), []) // eslint-disable-line react-hooks/exhaustive-deps
  const { data } = d
  const take = (text, from, to) => d.set({ step: 'write', original: text, mine: '', start: from, end: to }, true)

  if (data.step === 'pick') {
    const c = cands[at % Math.max(1, cands.length)]
    const pasteWords = wordCount(pasted)
    return (
      <Frame kind="half" saved={d.saved} err={d.err} onBack={onBack}>
        <p>{DRILLS[0].blurb}</p>
        {c && !own ? (
          <>
            <h3>A paragraph to practice on</h3>
            <Quote label="The paragraph">{c.text}</Quote>
            <p className="cl-prac-why">{c.reasons.join(' ')} {plural(c.words, 'word', 'words')}.</p>
            <div className="cl-row">
              <button className="cl-btn" data-v="primary" onClick={() => take(c.text, c.start, c.end)}>Use this paragraph</button>
              {cands.length > 1 ? <button className="cl-btn" data-v="ghost" onClick={() => setAt(i => i + 1)}>Another paragraph</button> : null}
              <button className="cl-btn" data-v="link" onClick={() => setOwn(true)}>Paste a different paragraph</button>
            </div>
          </>
        ) : (
          <>
            <h3>{c ? 'Paste a paragraph' : 'Your piece has no paragraph to practice on yet'}</h3>
            {!c ? <p>A paragraph needs at least {MIN_PARAGRAPH} words. Write one in your piece, or paste one here.</p> : null}
            <Area value={pasted} onChange={setPasted} label="A paragraph to practice on" placeholder="Paste a paragraph of at least 25 words." rows={6} />
            <div className="cl-row">
              <button className="cl-btn" data-v="primary" disabled={pasteWords < MIN_PARAGRAPH} onClick={() => take(pasted.trim(), -1, -1)}>Use this paragraph</button>
              {c ? <button className="cl-btn" data-v="ghost" onClick={() => setOwn(false)}>Back to my piece</button> : null}
              <span className="cl-prac-count">{pasteWords >= MIN_PARAGRAPH ? plural(pasteWords, 'word', 'words') : `${plural(pasteWords, 'word', 'words')}. Needs ${MIN_PARAGRAPH}.`}</span>
            </div>
          </>
        )}
      </Frame>
    )
  }

  const limit = Math.floor(wordCount(data.original) / 2)
  const n = wordCount(data.mine)
  if (data.step === 'write') {
    return (
      <Frame kind="half" saved={d.saved} err={d.err} onBack={onBack}>
        <p>Say the same thing in at most {plural(limit, 'word', 'words')}. Keep the idea and the words that carry it.</p>
        <Quote label="The paragraph">{data.original}</Quote>
        <Area value={data.mine} onChange={v => d.set({ mine: v })} label="Your shorter version" placeholder="Write it again, in half the words." rows={5} />
        <p className="cl-prac-count" data-state={n > limit ? 'over' : 'ok'}>{plural(n, 'word', 'words')}. The limit is {limit}.{n > limit ? ` ${n - limit} to go.` : ''}</p>
        <div className="cl-row">
          <button className="cl-btn" data-v="primary" disabled={!data.mine || !data.mine.trim()} onClick={() => d.set({ step: 'result' }, true)}>Check my version</button>
          <button className="cl-btn" data-v="ghost" onClick={() => d.set({ step: 'pick', original: '', mine: '' }, true)}>Pick another paragraph</button>
        </div>
      </Frame>
    )
  }

  const r = halfCheck(data.original, data.mine)
  const canUse = data.start >= 0 && !!onUse // only a paragraph taken from the piece can go back into it
  return (
    <Frame kind="half" saved={d.saved} err={d.err} onBack={onBack}>
      <p className="cl-prac-line">{halfLine(r)}</p>
      <dl className="cl-prac-facts">
        <dt>Length</dt><dd>{plural(r.originalWords, 'word', 'words')} became {plural(r.mineWords, 'word', 'words')}. {r.within ? 'That is inside the limit.' : `The limit is ${r.limit}.`}</dd>
        <dt>Quick check</dt><dd>{r.before === r.after ? `${plural(r.after, 'note', 'notes')} before and after.` : `${plural(r.before, 'note', 'notes')} before, ${plural(r.after, 'note', 'notes')} now.`}</dd>
        <dt>Main words kept</dt><dd>{list(r.kept)}</dd>
        <dt>Main words left out</dt><dd>{list(r.left)}. A word left out is not a mistake. Ask whether the reader needed it.</dd>
        <dt>Longest sentence</dt><dd>{plural(r.longest, 'word', 'words')}</dd>
      </dl>
      <div className="cl-prac-two">
        <div><h3>Before</h3><Quote label="Before">{data.original}</Quote></div>
        <div><h3>After</h3><Quote label="After">{data.mine}</Quote></div>
      </div>
      {used ? <p className="cl-status" role="status"><span>{used.message}</span></p> : null}
      <div className="cl-row">
        <button className="cl-btn" data-v="primary" onClick={onBack}>Done</button>
        <button className="cl-btn" data-v="ghost" onClick={() => d.set({ step: 'write' }, true)}>Edit my version</button>
        {canUse ? <button className="cl-btn" data-v="ghost" disabled={!!(used && used.ok)} onClick={() => setUsed(onUse(data.original, data.mine))}>Use my version in the piece</button> : null}
      </div>
    </Frame>
  )
}

// ---------------------------------------------------------------- franklin --
function FranklinDrill({ io, start, piece, body, onBack }) {
  const pieceId = piece && !piece.local && !piece.cached ? piece.id : undefined
  const d = useDrill(io, 'franklin', start || { data: { step: 'choose' } }, pieceId)
  const { data } = d
  const own = useMemo(() => paragraphs(body || '').filter(p => p.words >= MIN_PARAGRAPH && p.words <= MAX_PASSAGE).slice(0, 4).map(p => ({ ...p, text: String(body).slice(p.start, p.end) })), []) // eslint-disable-line react-hooks/exhaustive-deps
  const passageWords = wordCount(data.passage)

  if (data.step === 'choose') {
    return (
      <Frame kind="franklin" saved={d.saved} err={d.err} onBack={onBack}>
        <p>{DRILLS[1].blurb}</p>
        <h3>A passage you admire</h3>
        <Area value={data.passage} onChange={v => d.set({ passage: v })} label="A passage you admire" placeholder="Paste a paragraph or two of writing you wish you had written." rows={6} />
        <p className="cl-prac-count" data-state={passageWords > MAX_PASSAGE ? 'over' : 'ok'}>{passageWords ? `${plural(passageWords, 'word', 'words')}. ` : ''}Use between {MIN_PARAGRAPH} and {MAX_PASSAGE} words.</p>
        {own.length ? (
          <>
            <h3>Or take a paragraph from your own piece</h3>
            <div className="cl-prac-picks">
              {own.map(p => <button key={p.start} className="cl-btn" data-v="ghost" onClick={() => d.set({ passage: p.text })}>{glimpse(p.text, 8)}</button>)}
            </div>
          </>
        ) : null}
        <div className="cl-row">
          <button className="cl-btn" data-v="primary" disabled={passageWords < MIN_PARAGRAPH || passageWords > MAX_PASSAGE} onClick={() => d.set({ step: 'notes', notes: data.notes || '', mine: data.mine || '' }, true)}>Start with notes</button>
        </div>
      </Frame>
    )
  }
  if (data.step === 'notes') {
    return (
      <Frame kind="franklin" saved={d.saved} err={d.err} onBack={onBack}>
        <p>Read the passage twice. Then, for each sentence, write a few words on what it does for the reader. Write what the sentence does, not the words it uses.</p>
        <Quote label="The passage">{data.passage}</Quote>
        <Area value={data.notes} onChange={v => d.set({ notes: v })} label="Your notes, one line for each sentence" placeholder="One line for each sentence. For example: sets the scene, gives the number, turns on the reader." rows={6} />
        <div className="cl-row">
          <button className="cl-btn" data-v="primary" disabled={!data.notes || !data.notes.trim()} onClick={() => d.set({ step: 'rebuild' }, true)}>Hide the passage and rebuild</button>
          <button className="cl-btn" data-v="ghost" onClick={() => d.set({ step: 'choose' }, true)}>Change the passage</button>
        </div>
      </Frame>
    )
  }
  if (data.step === 'rebuild') {
    return (
      <Frame kind="franklin" saved={d.saved} err={d.err} onBack={onBack}>
        <p>The passage is out of sight. Write it again from your notes. If you can, take a break first: the longer the gap, the less you remember and the more you rebuild.</p>
        <Quote label="Your notes">{data.notes}</Quote>
        <Area value={data.mine} onChange={v => d.set({ mine: v })} label="Your rebuild" placeholder="Write the passage again, in your own words." rows={8} />
        <div className="cl-row">
          <button className="cl-btn" data-v="primary" disabled={!data.mine || !data.mine.trim()} onClick={() => d.set({ step: 'compare' }, true)}>Compare with the passage</button>
          <button className="cl-btn" data-v="ghost" onClick={() => d.set({ step: 'notes' }, true)}>Back to my notes</button>
        </div>
      </Frame>
    )
  }
  const r = franklinReport(data.passage, data.mine)
  return (
    <Frame kind="franklin" saved={d.saved} err={d.err} onBack={onBack}>
      <p className="cl-prac-line">{franklinLine(r)}</p>
      <div className="cl-prac-pair" role="table" aria-label="The passage beside your rebuild">
        <div className="cl-prac-row" role="row"><h3 role="columnheader">The passage</h3><h3 role="columnheader">Your rebuild</h3></div>
        {r.pairs.map((p, i) => (
          <div key={i} className="cl-prac-row" role="row">
            <div className="cl-prac-cell" role="cell"><p>{p.model}</p></div>
            <div className="cl-prac-cell" role="cell">{p.mine ? <p>{p.mine}</p> : <p className="cl-prac-none">Nothing in your rebuild matches this sentence.</p>}</div>
          </div>
        ))}
      </div>
      {r.extra.length ? <><h3>Sentences of yours with no match</h3><Quote label="Unmatched sentences">{r.extra.join(' ')}</Quote></> : null}
      <dl className="cl-prac-facts">
        <dt>Main words you used</dt><dd>{list(r.shared)}</dd>
        <dt>Main words you left out</dt><dd>{list(r.missing)}</dd>
        <dt>Main words you added</dt><dd>{list(r.added)}</dd>
      </dl>
      <p>Where the two differ, ask who did it better. Sometimes the passage did. Sometimes you found a plainer way, and that is worth keeping.</p>
      <div className="cl-row">
        <button className="cl-btn" data-v="primary" onClick={onBack}>Done</button>
        <button className="cl-btn" data-v="ghost" onClick={() => d.set({ step: 'rebuild' }, true)}>Rebuild it again</button>
      </div>
    </Frame>
  )
}

// ------------------------------------------------------------------ ladder --
function LadderDrill({ io, start, piece, onBack }) {
  const pieceId = piece && !piece.local && !piece.cached ? piece.id : undefined
  const d = useDrill(io, 'ladder', start || { data: { step: LADDER[0].id } }, pieceId)
  const { data } = d
  const at = LADDER.findIndex(s => s.id === data.step)
  const steps = (
    <ol className="cl-prac-steps" aria-label="The steps">
      {LADDER.map((s, i) => <li key={s.id} aria-current={i === at ? 'step' : undefined} data-past={at < 0 || i < at ? '' : undefined}>{s.name}</li>)}
    </ol>
  )
  if (at >= 0) {
    const s = LADDER[at], prev = at ? LADDER[at - 1] : null
    const check = stageCheck(s.id, data[s.id])
    const last = at === LADDER.length - 1
    return (
      <Frame kind="ladder" saved={d.saved} err={d.err} onBack={onBack}>
        {at === 0 ? <p>{DRILLS[2].blurb}</p> : null}
        {steps}
        <h3>{s.name}</h3>
        <p>{s.ask}{at === 0 ? ' It can be about your piece or about anything you want to think through.' : ''}</p>
        {prev ? <><p className="cl-prac-label">What you wrote for {prev.name.toLowerCase()}</p><Quote label={prev.name}>{data[prev.id]}</Quote></> : null}
        <Area value={data[s.id]} onChange={v => d.set({ [s.id]: v })} label={s.name} placeholder={at === 0 ? 'The whole idea, in one sentence.' : 'Write it here.'} rows={s.max > 200 ? 12 : s.max > 60 ? 7 : 3} />
        <p className="cl-prac-count" data-state={check.state}>{check.line}</p>
        <div className="cl-row">
          <button className="cl-btn" data-v="primary" disabled={!data[s.id] || !data[s.id].trim()} onClick={() => d.set({ step: last ? 'compare' : LADDER[at + 1].id }, true)}>{last ? 'See what is left' : 'Next step'}</button>
          {at ? <button className="cl-btn" data-v="ghost" onClick={() => d.set({ step: LADDER[at - 1].id }, true)}>Back one step</button> : null}
        </div>
      </Frame>
    )
  }
  const first = data[LADDER[0].id] || '', end = data[LADDER[4].id] || ''
  const r = ladderReport(first, end)
  return (
    <Frame kind="ladder" saved={d.saved} err={d.err} onBack={onBack}>
      <p className="cl-prac-line">{ladderLine(r)}</p>
      <div className="cl-prac-two">
        <div><h3>Your first sentence</h3><Quote label="Your first sentence">{first}</Quote></div>
        <div><h3>Your last sentence</h3><Quote label="Your last sentence">{end}</Quote></div>
      </div>
      <dl className="cl-prac-facts">
        <dt>Main words held</dt><dd>{list(r.held)}</dd>
        <dt>Main words lost</dt><dd>{list(r.lost)}</dd>
        <dt>Main words brought in</dt><dd>{list(r.brought)}</dd>
      </dl>
      <p>If the last sentence says what the first one meant, the idea held. If it says something better, keep that one.</p>
      <details className="cl-prac-between">
        <summary>The steps in between</summary>
        {LADDER.slice(1, 4).map(s => <div key={s.id}><h3>{s.name}</h3><Quote label={s.name}>{data[s.id]}</Quote></div>)}
      </details>
      <div className="cl-row">
        <button className="cl-btn" data-v="primary" onClick={onBack}>Done</button>
        <button className="cl-btn" data-v="ghost" onClick={() => d.set({ step: LADDER[4].id }, true)}>Change my last sentence</button>
      </div>
    </Frame>
  )
}

// ------------------------------------------------------------------- sheet --
export function PracticeSheet({ io, piece, body, onClose, onUse }) {
  const [run, setRun] = useState(null) // { kind, start } while a drill is open; start is a saved drill to pick up, or null
  const [items, setItems] = useState(null)
  const [ask, setAsk] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  useEffect(() => {
    if (run) return undefined
    let live = true
    io.rest('/drills').then(r => { if (live) setItems(r.drills) }).catch(e => { if (live) { setItems([]); setErr(io.errorOf(e).detail) } })
    return () => { live = false }
  }, [run]) // eslint-disable-line react-hooks/exhaustive-deps

  async function remove(id) {
    setBusy(true); setErr(null)
    try { const r = await io.post(`/drills/${id}/remove`); setItems(r.drills); setAsk(null) } catch (e) { setErr(io.errorOf(e).detail) } finally { setBusy(false) }
  }

  if (run) {
    const back = () => setRun(null)
    const props = { io, start: run.start, piece, body, onBack: back }
    // The key makes a different drill (or the same one picked up again) start from its own saved words.
    if (run.kind === 'half') return <HalfDrill key={run.key} {...props} onUse={onUse} />
    if (run.kind === 'franklin') return <FranklinDrill key={run.key} {...props} />
    return <LadderDrill key={run.key} {...props} />
  }

  const go = (kind, start) => setRun({ kind, start, key: `${kind}-${start ? start.id : Date.now()}` })
  return (
    <div className="cl-sheet cl-prac" role="dialog" aria-label="Practice">
      <h2>Practice</h2>
      <p>Short drills that use the same checks your editor and the Quick check use. They run in your page, and nothing here goes to a model.</p>
      <div className="cl-prac-drills">
        {DRILLS.map(x => (
          <div className="cl-prac-drill" key={x.id}>
            <h3>{x.name}</h3>
            <p>{x.blurb}</p>
            <button className="cl-btn" data-v="primary" onClick={() => go(x.id, null)}>Start</button>
          </div>
        ))}
      </div>

      <h3>Your practice</h3>
      {err ? <p className="cl-status" role="status"><span>{err}</span></p> : null}
      {items && items.length ? (
        <ul className="cl-prac-list">
          {items.map(x => {
            const open = x.status === 'open'
            const text = x.data.original || x.data.passage || x.data.sentence || ''
            return (
              <li className="cl-prac-item" key={x.id}>
                <b>{NAME[x.kind] || 'Practice'}</b>
                <span>{open ? `In progress, last worked on ${timeAgo(x.updated)}. ` : `Finished ${timeAgo(x.updated)}. `}{open ? glimpse(text, 9) : x.data.summary || ''}</span>
                <span className="cl-prac-acts">
                  {open ? <button className="cl-btn" data-v="ghost" disabled={busy} onClick={() => go(x.kind, x)}>Continue</button> : null}
                  <button className="cl-btn" data-v="ghost" disabled={busy} aria-label={`Remove this ${NAME[x.kind] || 'practice'}`} onClick={() => setAsk(x.id)}>Remove</button>
                </span>
                {ask === x.id ? (
                  <div className="cl-confirm" role="alertdialog" aria-label="Remove this practice">
                    <p>Remove this practice? What you wrote in it is erased from The Clearing's saved data. Your pieces are not touched.</p>
                    <div className="cl-row">
                      <button className="cl-btn" data-v="danger" disabled={busy} onClick={() => remove(x.id)} autoFocus>Remove it</button>
                      <button className="cl-btn" data-v="ghost" disabled={busy} onClick={() => setAsk(null)}>Keep it</button>
                    </div>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {items && !items.length ? <p>Nothing here yet. A drill you start, finished or not, is kept so you can look back at it.</p> : null}
      <div className="cl-row"><button className="cl-btn" data-v="primary" onClick={onClose}>Close</button></div>
    </div>
  )
}

export const CSS = `
.cl-sheet.cl-prac{width:min(740px,100%)}
.cl-prac-drills{display:grid;gap:10px;margin-top:14px}
.cl-prac-drill{display:grid;grid-template-columns:1fr auto;gap:3px 16px;align-items:center;padding:12px 14px;border-radius:var(--cl-radius);box-shadow:inset 0 0 0 1px var(--cl-stroke)}
.cl-sheet .cl-prac-drill h3{margin:0;font-size:14.5px}
.cl-sheet .cl-prac-drill p{margin:0;font-size:13.5px;line-height:1.5;grid-column:1}
.cl-prac-drill > .cl-btn{grid-row:1 / span 2;grid-column:2}
.cl-prac-quote{margin:8px 0 12px;padding:10px 14px;font-family:var(--cl-page);font-size:15.5px;line-height:1.6;white-space:pre-wrap;box-shadow:inset 2px 0 0 var(--cl-accent)}
.cl-prac-area{min-height:96px;resize:vertical;margin-top:8px}
.cl-sheet .cl-prac-count{margin:6px 0 0;font-size:13.5px;font-variant-numeric:tabular-nums}
.cl-prac-count[data-state=over],.cl-prac-count[data-state=long],.cl-prac-count[data-state=short]{font-weight:600}
.cl-sheet .cl-prac-line{font-size:15px;line-height:1.5;font-weight:500}
.cl-sheet .cl-prac-why,.cl-sheet .cl-prac-label{font-size:13.5px;margin:0 0 8px}
.cl-sheet .cl-prac-label{font-weight:600;margin-top:10px}
.cl-prac-facts{display:grid;grid-template-columns:max-content 1fr;gap:6px 18px;margin:12px 0;font-size:13.5px;line-height:1.5}
.cl-prac-facts dt{font-weight:600}
.cl-prac-facts dd{margin:0;overflow-wrap:anywhere}
.cl-prac-two{display:grid;grid-template-columns:1fr 1fr;gap:4px 16px}
.cl-prac-two .cl-prac-quote{margin-top:4px}
.cl-prac-pair{display:grid;grid-template-columns:1fr 1fr;gap:0 16px;margin:10px 0}
.cl-sheet .cl-prac-pair h3{margin:0 0 6px}
.cl-prac-row{display:grid;grid-template-columns:subgrid;grid-column:1 / -1;gap:0 16px;margin-bottom:10px}
.cl-prac-cell{padding:2px 10px;box-shadow:inset 2px 0 0 var(--cl-stroke)}
.cl-sheet .cl-prac-cell p{margin:0;font-family:var(--cl-page);font-size:15px;line-height:1.5}
.cl-sheet .cl-prac-cell .cl-prac-none{font-family:var(--cl-sans);font-size:13.5px}
.cl-prac-picks{display:grid;gap:6px;margin-top:6px}
.cl-prac-picks .cl-btn{text-align:left;white-space:normal}
.cl-prac-steps{display:flex;flex-wrap:wrap;gap:4px;margin:10px 0 2px;padding:0;list-style:none}
.cl-prac-steps li{padding:4px 9px;font-size:12.5px;border-radius:var(--cl-radius);box-shadow:inset 0 0 0 1px var(--cl-stroke)}
.cl-prac-steps li[data-past]{box-shadow:inset 0 0 0 1px var(--cl-accent)}
.cl-prac-steps li[aria-current=step]{font-weight:600;background:var(--cl-wash);box-shadow:inset 0 0 0 1.5px var(--cl-accent)}
.cl-prac-between{margin:10px 0}
.cl-prac-between summary{font-size:13.5px;font-weight:600;cursor:pointer;border-radius:var(--cl-radius)}
.cl-prac-between summary:focus-visible{outline:2px solid var(--cl-accent);outline-offset:2px}
.cl-prac-foot{justify-content:space-between}
.cl-prac-saved{font-size:12.5px}
.cl-prac-list{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:2px}
.cl-prac-item{display:grid;grid-template-columns:1fr auto;gap:2px 12px;align-items:center;padding:8px 10px;border-radius:var(--cl-radius)}
.cl-prac-item:hover{background:var(--cl-wash)}
.cl-prac-item b{font-weight:500;font-size:13.5px}
.cl-prac-item > span:not(.cl-prac-acts){font-size:12.5px;grid-column:1;overflow-wrap:anywhere}
.cl-prac-acts{grid-row:1 / span 2;grid-column:2;display:flex;gap:6px}
.cl-prac-item .cl-confirm{grid-column:1 / -1}
@container (max-width:640px){.cl-prac-two,.cl-prac-pair{grid-template-columns:1fr}.cl-prac-facts{grid-template-columns:1fr;gap:0}.cl-prac-facts dd{margin-bottom:8px}.cl-prac-row{grid-template-columns:1fr}}
`
