// @jsxRuntime automatic
// Keepers: the sentences a writer is proud of, kept across every piece, with a place to browse them and take one out.
// The backend keeps them (store.py, in the plugin's own data folder); this sheet only lists, adds and removes. The room
// passes `io` (its rest and post helpers and the plain-words error reader), so this file never touches the network itself.
import { useEffect, useMemo, useRef, useState } from 'react'
import { FILTER_FROM, countLine, filterKeepers, fromLine, groupByMonth, keepable } from './keepers.js'

export function KeepersSheet({ io, piece, here = '', onClose, onCount }) {
  const [list, setList] = useState(null)
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [ask, setAsk] = useState(null) // the id of a sentence waiting for the writer to confirm taking it out
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null) // { ok, text }
  const boxRef = useRef(null)
  const pieceId = piece && !piece.local && !piece.cached ? piece.id : undefined

  useEffect(() => {
    let live = true
    io.rest('/keepers').then(r => { if (live) { setList(r.keepers); onCount && onCount(r.keepers.length) } })
      .catch(e => { if (live) { setList([]); setStatus({ ok: false, text: io.errorOf(e).detail }) } })
    return () => { live = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function add(words) {
    const check = keepable(words)
    if (!check.ok) { setStatus({ ok: false, text: check.why }); return false }
    setBusy(true); setStatus(null)
    try {
      const k = await io.post('/keepers', { text: words, piece_id: pieceId })
      setList(l => { const next = [k, ...(l || [])]; onCount && onCount(next.length); return next })
      setStatus({ ok: true, text: 'Kept.' })
      return true
    } catch (e) { setStatus({ ok: false, text: io.errorOf(e).detail }); return false } finally { setBusy(false) }
  }

  async function remove(id) {
    setBusy(true); setStatus(null)
    try {
      const r = await io.post(`/keepers/${id}/remove`)
      setList(r.keepers); setAsk(null); onCount && onCount(r.keepers.length)
      setStatus({ ok: true, text: 'Taken out of your keepers.' })
    } catch (e) { setStatus({ ok: false, text: io.errorOf(e).detail }) } finally { setBusy(false) }
  }

  const shown = useMemo(() => filterKeepers(list || [], query), [list, query])
  const groups = useMemo(() => groupByMonth(shown), [shown])
  const total = list ? list.length : 0
  const hereWords = String(here || '').replace(/\s+/g, ' ').trim()

  return (
    <div className="cl-sheet cl-keep" role="dialog" aria-label="Keepers">
      <h2>Keepers</h2>
      <p>Sentences you are proud of, kept across every piece. The editor never reads them, and they stay if you delete the piece they came from.</p>

      <div className="cl-keep-add">
        <label className="cl-label2" htmlFor="cl-keep-box">Add a sentence</label>
        <textarea id="cl-keep-box" ref={boxRef} className="cl-field-input cl-pastebox cl-keep-box" rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="Type or paste a sentence you want to keep." />
        <div className="cl-row">
          <button className="cl-btn" data-v="primary" disabled={busy || !text.trim()} onClick={async () => { if (await add(text)) { setText(''); boxRef.current && boxRef.current.focus() } }}>Keep it</button>
          {hereWords && keepable(hereWords).ok ? <button className="cl-btn" data-v="ghost" disabled={busy} onClick={() => add(hereWords)}>Keep the sentence at my cursor</button> : null}
        </div>
        {hereWords && keepable(hereWords).ok ? <p className="cl-keep-here">At your cursor: {hereWords}</p> : null}
      </div>

      {status ? <p className="cl-status" role="status"><span>{status.text}</span></p> : null}

      {list && list.length ? (
        <div className="cl-keep-head">
          <b>{countLine(total)}</b>
          {total >= FILTER_FROM ? <input className="cl-field-input cl-keep-find" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a word" aria-label="Find in your keepers" /> : null}
        </div>
      ) : null}

      {groups.map(g => (
        <section key={g.label} aria-label={g.label}>
          <h3>{g.label}</h3>
          <ul className="cl-keep-list">
            {g.items.map(k => (
              <li className="cl-keep-item" key={k.id}>
                <p className="cl-keep-text">{k.text}</p>
                <span className="cl-keep-from">{fromLine(k)}</span>
                <button className="cl-btn" data-v="ghost" disabled={busy} aria-label={`Take out: ${k.text.slice(0, 60)}`} onClick={() => setAsk(k.id)}>Take out</button>
                {ask === k.id ? (
                  <div className="cl-confirm" role="alertdialog" aria-label="Take out of your keepers">
                    <p>Take this sentence out of your keepers? It is erased from The Clearing's saved data. Your pieces are not touched.</p>
                    <div className="cl-row">
                      <button className="cl-btn" data-v="danger" disabled={busy} onClick={() => remove(k.id)} autoFocus>Take it out</button>
                      <button className="cl-btn" data-v="ghost" disabled={busy} onClick={() => setAsk(null)}>Keep it</button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {list && !list.length ? <p className="cl-keep-empty">Nothing kept yet. Select a sentence in your piece and press Keep, or add one above.</p> : null}
      {list && list.length && !shown.length ? <p className="cl-keep-empty">No kept sentence has those words.</p> : null}

      <div className="cl-row"><button className="cl-btn" data-v="primary" onClick={onClose}>Close</button></div>
    </div>
  )
}

export const CSS = `
.cl-sheet.cl-keep{width:min(640px,100%)}
.cl-keep-add{margin-top:14px}
.cl-keep-box{min-height:74px;resize:vertical}
.cl-keep-here{font-family:var(--cl-page);font-size:14.5px;line-height:1.5;margin:8px 0 0 !important;padding-left:10px;box-shadow:inset 2px 0 0 var(--cl-stroke);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.cl-keep-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:22px}
.cl-keep-head b{font-size:13.5px;font-weight:600}
.cl-keep-find{width:min(220px,100%);margin-top:0}
.cl-keep-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.cl-keep-item{display:grid;grid-template-columns:1fr auto;gap:3px 12px;align-items:start;padding:10px 12px;border-radius:var(--cl-radius);box-shadow:inset 2px 0 0 var(--cl-accent)}
.cl-keep-item:hover{background:var(--cl-wash)}
.cl-sheet .cl-keep-text{font-family:var(--cl-page);font-size:16px;line-height:1.5;margin:0;grid-column:1}
.cl-keep-from{font-size:12.5px;grid-column:1}
.cl-keep-item > .cl-btn{grid-row:1 / span 2;grid-column:2}
.cl-keep-item .cl-confirm{grid-column:1 / -1}
.cl-sheet .cl-keep-empty{margin-top:18px}
@media (prefers-reduced-motion:reduce){.cl-keep-item{transition:none}}
`
