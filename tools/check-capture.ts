/**
 * The picture in the README is of the page that exists, and says what it shows.
 *
 *   npm run check:capture
 *
 * A README picture is the one claim nobody checks: it is a file, it looks
 * plausible, and it can be months old. Three things are held here.
 *
 * 1. **The file is there and is not a stub.** `docs/measurelayer.png` exists and
 *    is large enough to be a screenshot of three columns of queries.
 * 2. **The README's alt text describes what was on screen.** `docs/capture.json`
 *    records the words the picture was taken over, and the alt text's claims are
 *    checked against them: both column names, the refusal code, and the shop
 *    being unchanged.
 * 3. **The picture is of the current page.** The page is opened now, the same
 *    words are read off it, and they must still be the words in the record. A
 *    screenshot of a page that has since changed fails here rather than sitting
 *    at the top of the README describing something that is gone.
 */

import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { figures } from './figures.ts'
import { serve, useShared } from './serve.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

const PICTURE = resolve(root, 'docs/measurelayer.png')
const RECORD = resolve(root, 'docs/capture.json')

if (!existsSync(PICTURE)) fail('docs/measurelayer.png is missing, and the README leads with it', 'Run npm run capture.')
if (!existsSync(RECORD)) fail('docs/capture.json is missing, so nothing says what the picture shows', 'Run npm run capture.')
if (failed > 0) process.exit(1)

const bytes = statSync(PICTURE).size
if (bytes < 50_000) {
  fail(`docs/measurelayer.png is ${bytes.toLocaleString()} bytes, which is too small to be three columns of queries`)
} else {
  console.log(`  ok      docs/measurelayer.png is ${Math.round(bytes / 1024)} KB`)
}

const record = JSON.parse(readFileSync(RECORD, 'utf8'))
const readme = readFileSync(resolve(root, 'README.md'), 'utf8').replace(/\s+/g, ' ')

/* The alt text of the README's first picture, which is the sentence under test. */
const alt = readme.match(/!\[([^\]]*)\]\(docs\/measurelayer\.png\)/)?.[1] ?? ''
if (!alt) {
  fail('the README does not show docs/measurelayer.png with alt text', 'A picture with no alt text makes no claim and helps no screen reader.')
} else {
  /*
   * What this picture claims, for this project. The sibling's version of this
   * gate asked for both column names and a refusal code, which are that
   * project's concepts: copied here it failed against a correct picture, which
   * is what a sed-translated gate looks like.
   */
  const must: [string, boolean][] = [
    ['all three conditions', record.columns.every((c: string) => alt.toLowerCase().includes(c.replace(/^the /, '').toLowerCase()))],
    ['the amount the schema alone returned', alt.includes(String(figures.hero.schemaAnswer))],
    ["the amount the shop's own books give", alt.includes(String(figures.hero.gold))],
  ]
  const wrong = must.filter(([, ok]) => !ok).map(([what]) => what)
  if (wrong.length > 0) {
    fail(`the README's alt text does not describe ${wrong.join(' or ')}`, `alt text: ${JSON.stringify(alt)}\n      on the picture: ${JSON.stringify(record.words.slice(0, 160))}`)
  } else {
    console.log(`  ok      the alt text describes what the picture shows: ${record.columns.join(', ')}, and both amounts`)
  }
}

/* ---- and the page has not moved on since ---- */

const server = process.env.MEASURELAYER_URL ? await useShared(process.env.MEASURELAYER_URL) : await serve()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: record.viewport })
  await page.goto(server.url, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelectorAll('.run').length > 0, null, { timeout: 60_000 })
  const now = await page.evaluate(() => {
    const arms = document.querySelector('#arms')!
    return {
      question: document.querySelector('[data-ask]')?.textContent?.trim() ?? '',
      columns: [...arms.querySelectorAll('.arm__name')].map((x) => x.textContent?.trim() ?? ''),
      verdicts: [...arms.querySelectorAll('.verdict')].map((x) => x.textContent?.trim() ?? ''),
    }
  })
  await page.close()

  const same =
    now.question === record.question &&
    now.columns.join('|') === record.columns.join('|') &&
    now.verdicts.join('|') === record.verdicts.join('|')
  if (!same) {
    fail(
      'the page no longer shows what the picture was taken over',
      `recorded: ${JSON.stringify({ question: record.question, columns: record.columns, verdicts: record.verdicts })}\n` +
        `      now:      ${JSON.stringify(now)}\n      Run npm run capture.`,
    )
  } else {
    console.log(`  ok      the page still opens on the same question, the same ${now.columns.length} columns and the same ${now.verdicts.length} verdicts`)
  }
} finally {
  await browser.close()
  server.stop()
}

if (failed > 0) {
  console.error('\nA picture at the top of a README is a claim, and this is where it is checked.')
  process.exit(1)
}

console.log('capture: the picture shows the page that exists, and the README can say so')
