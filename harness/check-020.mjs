#!/usr/bin/env node
// Check the three 0.2 features in a real browser, against the harness's stand-in backend: Draft first (the page stays
// clear, the editor refuses, "I'm done" opens the Quick check), Practice (the three drills, saving, Use my version) and
// Keepers (the selection bar, the list, adding, taking out). Exits 1 on any failed check.
//
//   /usr/bin/python3 -m http.server 8851 --bind 127.0.0.1 --directory .      (from the repo root)
//   PLAYWRIGHT=<path to the playwright package> PORT=8851 SHOTS=<folder> PROFILE=<scratch folder> node harness/check-020.mjs
//
// Runs the Playwright headless shell (never Google Chrome) on an explicit profile folder, and removes the folder when
// it finishes. Needs network for the harness's React imports (esm.sh). With SHOTS set, also writes one screenshot per
// screen there.
import { createRequire } from 'node:module'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')
const BASE = `http://127.0.0.1:${process.env.PORT || 8851}/harness/`
const SHELL = process.env.SHELL_BIN || `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell`
const PROFILE = process.env.PROFILE
if (!PROFILE) { console.error('Set PROFILE to a scratch folder for the browser profile.'); process.exit(2) }
const SHOTS = process.env.SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const failures = []
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what) }

const context = await chromium.launchPersistentContext(PROFILE, { executablePath: SHELL, headless: true, viewport: { width: 1440, height: 900 }, args: ['--mute-audio'] })
async function open(query, shot, { dark = false } = {}) {
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(`${BASE}?${query}${dark ? '&theme=dark' : ''}`)
  await page.waitForSelector('[data-ready="1"]', { timeout: 90000 })
  await page.waitForTimeout(300)
  const snap = async name => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }) }
  if (shot) await snap(shot)
  return { page, errors, snap, calls: () => page.evaluate(() => window.__calls) }
}
const text = (page, sel) => page.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel)
const count = (page, sel) => page.evaluate(s => document.querySelectorAll(s).length, sel)
const done = async ({ page, errors }, what) => { check(!errors.length, `${what}: no page errors${errors.length ? ` (${errors[0]})` : ''}`); await page.close() }

try {
  // ------------------------------------------------------------ draft first --
  {
    const o = await open('state=drafting', 'drafting-light')
    const { page } = o
    check(await count(page, '.cl-desk-drafting') === 1, 'drafting: the desk is replaced by the drafting note')
    check(await count(page, '.cl-desk-read') === 0 && await count(page, '.cl-desk-row') === 0, 'drafting: no Read my piece, no other desk row')
    check((await text(page, '.cl-desk-done')) === "I'm done", 'drafting: one button, "I\'m done"')
    check(await count(page, '.cl-mk') === 0, 'drafting: no marks on the page even though the text has stock phrases')
    check(await page.evaluate(() => document.querySelector('.cl-body').spellcheck === false), 'drafting: the browser spell check is off')
    check(await count(page, '.cl-ask[data-drafting]') === 1 && await count(page, '.cl-askinput') === 0, 'drafting: the Ask line is replaced by a quiet label')
    check(await count(page, '.cl-mic') === 1, 'drafting: the mic stays')
    check(await count(page, '.cl-count') >= 1 && await count(page, '.cl-histbtn') === 2 && /Finish/.test(await text(page, '.cl-top')), 'drafting: word count, Undo, Redo and Finish stay')
    check(await count(page, '.cl-nums b') === 0 && await count(page, '.cl-ticks i') === 0, 'drafting: no numerals or ticks in the margin')
    await page.evaluate(() => document.querySelector('.cl-body').dispatchEvent(new KeyboardEvent('keydown', { key: 'e', metaKey: true, ctrlKey: true, bubbles: true })))
    await page.waitForTimeout(250)
    check(await count(page, '.cl-askinput') === 0, 'drafting: Cmd E does not open the Ask line')
    const calls = await o.calls()
    check(calls.some(c => /\/drafting$/.test(c.path) && c.body.on === true), 'drafting: the backend was told drafting began')
    check(!calls.some(c => c.path === '/passes'), 'drafting: nothing was sent to the editor')
    await done(o, 'drafting')
  }
  {
    const o = await open('state=drafting&theme=dark&shape=1', 'drafting-dark')
    check(await count(o.page, '.cl-shape') === 0, 'drafting: the shape strip is hidden while drafting')
    await done(o, 'drafting dark')
  }
  {
    const o = await open('state=draftdone', 'draftdone-light')
    const { page } = o
    check(await count(page, '.cl-desk-drafting') === 0, 'done: the drafting note is gone')
    check(await count(page, '.cl-mk') > 0, 'done: the Quick check marks the draft')
    check(/Quick check/.test(await text(page, '.cl-margin')), 'done: the Quick check walk opens in the margin')
    const calls = await o.calls()
    const off = calls.find(c => /\/drafting$/.test(c.path) && c.body.on === false)
    check(!!off && /Arturo/.test(off.body.body) && off.body.title.length > 0, 'done: the draft and the title were sent with "I\'m done"')
    check(!calls.some(c => c.path === '/passes'), 'done: still nothing sent to the editor model')
    await done(o, 'draft done')
  }

  // ---------------------------------------------------------------- practice --
  {
    const o = await open('state=practice', 'practice-home')
    check(await count(o.page, '.cl-prac-drill') === 3, 'practice: three drills')
    check(/nothing here goes to a model/i.test(await text(o.page, '.cl-prac')), 'practice: says plainly that nothing goes to a model')
    await done(o, 'practice home')
  }
  {
    const o = await open('state=half2', 'half-write')
    check(/at most \d+ words/.test(await text(o.page, '.cl-prac')) && /The limit is \d+\./.test(await text(o.page, '.cl-prac-count')), 'half: the limit is shown beside the writing box')
    await done(o, 'half write')
  }
  {
    const o = await open('state=half3', 'half-result')
    const { page } = o
    const t = await text(page, '.cl-prac')
    check(/Quick check/.test(t) && /Main words kept/.test(t) && /Main words left out/.test(t), 'half: the result shows the Quick check, kept and left-out words')
    await page.waitForTimeout(2200)
    const calls = await o.calls()
    const saved = calls.filter(c => /^\/drills(\/|$)/.test(c.path) && c.method === 'POST' && c.body.status === 'done')
    check(saved.length >= 1 && /main words/.test(saved[saved.length - 1].body.data.summary || ''), 'half: finishing saved the drill as done with its summary line')
    check(new Set(calls.filter(c => c.path === '/drills' && c.method === 'POST').map(c => c.body.kind)).size === 1 && calls.filter(c => c.path === '/drills' && c.method === 'POST').length === 1, 'half: one drill record was made, then updated')
    const before = await page.evaluate(() => document.querySelector('.cl-body') ? document.querySelector('.cl-body').value : '')
    await page.click('text=Use my version in the piece')
    await page.waitForTimeout(500)
    const body = await page.evaluate(() => document.querySelector('.cl-body').value)
    check(await count(page, '.cl-shade') === 0 && body.includes('The memo calls the cut a modest efficiency.') && body.length < before.length, 'half: Use my version swaps the paragraph in the page and closes the sheet')
    await done(o, 'half result')
  }
  {
    const o = await open('state=franklin1', 'franklin-choose')
    await done(o, 'franklin choose')
  }
  {
    const o = await open('state=franklin', 'franklin-compare')
    const { page } = o
    check(await count(page, '.cl-prac-row') >= 3, 'franklin: the passage and the rebuild sit side by side, sentence by sentence')
    check(/Main words you left out/.test(await text(page, '.cl-prac')), 'franklin: lists the main words left out and added')
    const calls = await o.calls()
    check(calls.some(c => /^\/drills/.test(c.path) && c.body.status === 'done' && c.body.data.step === 'compare'), 'franklin: saved as done')
    await done(o, 'franklin compare')
  }
  {
    const o = await open('state=ladder', 'ladder-step')
    check(await count(o.page, '.cl-prac-steps li') === 5 && await count(o.page, '.cl-prac-steps li[aria-current=step]') === 1, 'ladder: five steps, one marked as the current')
    check(/inside \d+ to \d+ words|Aim for/.test(await text(o.page, '.cl-prac-count')), 'ladder: the range for the step is shown')
    await done(o, 'ladder step')
  }
  {
    const o = await open('state=ladderend', 'ladder-end')
    check(/main words from your first/.test(await text(o.page, '.cl-prac-line')), 'ladder: the end compares the first and last sentence')
    await done(o, 'ladder end')
  }

  // ----------------------------------------------------------------- keepers --
  {
    const o = await open('state=keepbar', 'keepbar')
    check(/Keep/.test(await text(o.page, '.cl-selbar')), 'keepers: a selected sentence gets a Keep button in the selection bar')
    await done(o, 'keep bar')
  }
  {
    const o = await open('state=keepbarclick')
    const calls = await o.calls()
    const k = calls.find(c => c.path === '/keepers' && c.method === 'POST')
    check(!!k && /modest efficiency/.test(k.body.text) && !!k.body.piece_id, 'keepers: Keep sends the selected words and the piece they came from')
    await done(o, 'keep click')
  }
  {
    const o = await open('state=keepers', 'keepers')
    const { page } = o
    check(await count(page, '.cl-keep-item') === 4, 'keepers: the four kept sentences are listed')
    const months = await page.evaluate(() => [...document.querySelectorAll('.cl-keep h3')].map(h => h.textContent))
    check(months.join('|') === 'December 2026|November 2026|October 2026', `keepers: grouped by month, newest first (${months.join(', ')})`)
    check(/From Notes on the zoning hearing, Dec 3/.test(await text(page, '.cl-keep')), 'keepers: each says which piece it came from and when')
    await page.fill('#cl-keep-box', 'The ice had closed the channel by morning.')
    await page.click('text=Keep it >> nth=0')
    await page.waitForTimeout(300)
    check(await count(page, '.cl-keep-item') === 5, 'keepers: a typed sentence is added')
    await page.fill('#cl-keep-box', 'the ICE had closed the channel by morning.')
    await page.click('text=Keep it >> nth=0')
    await page.waitForTimeout(300)
    check(/You already keep that sentence/.test(await text(page, '.cl-keep')) && await count(page, '.cl-keep-item') === 5, 'keepers: a repeated sentence is refused in plain words')
    await o.snap('keepers-added')
    await page.click('.cl-keep-item >> nth=0 >> text=Take out')
    await page.waitForTimeout(150)
    check(await count(page, '.cl-confirm') === 1, 'keepers: taking one out asks first')
    await page.click('.cl-confirm >> text=Take it out')
    await page.waitForTimeout(300)
    check(await count(page, '.cl-keep-item') === 4, 'keepers: confirming takes it out')
    await done(o, 'keepers')
  }
} finally {
  await context.close()
  rmSync(PROFILE, { recursive: true, force: true })
}
if (failures.length) { console.log(`\n${failures.length} check(s) failed`); process.exit(1) }
console.log('\nAll checks passed')
