/**
 * The page states what the runs recorded, and draws the comparison it claims.
 *
 *   npm run check:page
 *
 * Two kinds of assertion, and the second is the one worth the file.
 *
 * **The figures**, read out of the rendered page's own text. `check:claims` does
 * this for the README; this does it for the surface a reader looks at, and the
 * two can drift apart because nothing else holds them together.
 *
 * **The comparison.** This page exists to show one question answered three ways:
 * wrong with the schema alone, right with a markdown glossary, right with an
 * ontology carrying the same definitions. That is a property of what is in the
 * three columns, not of any percentage, and a page could state every figure
 * correctly while rendering the columns in the wrong order or marking the wrong
 * one right. So the columns are read, in the order they appear on screen rather
 * than in the markup, and each one's verdict is compared with the recording.
 *
 * It also holds the shipped headline to the README's, so the two sentences
 * cannot drift, and it reads both texts off the page: the whole claim is that
 * they are indistinguishable, and a page that shows only one of them is making
 * that claim without showing its evidence.
 */

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { data, figures, CONDITIONS } from './figures.ts'
import { serve, useShared } from './serve.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const f = figures

/** What the page must say, in the words it says it. */
const CLAIMS: [string, string][] = [
  ['the schema row', `${f.schema.runs} ${f.schema.correct} ${f.percent.schema} ${f.schema.errors}`],
  ['the glossary row', `${f.glossary.runs} ${f.glossary.correct} ${f.percent.glossary} ${f.glossary.errors}`],
  ['the ontology row', `${f.ontology.runs} ${f.ontology.correct} ${f.percent.ontology} ${f.ontology.errors}`],
  ['the questions the two texts disagree on', `disagree on ${f.textsDisagree.length} of ${f.questions} questions`],
  ['the size of both texts', `The glossary is ${f.glossaryChars.toLocaleString()} characters of markdown and the ontology ${f.ontologyChars.toLocaleString()} of Turtle`],
  ['the questions the glossary lost', `${f.definitionsLost.glossary.length} questions the schema alone got right were lost with the glossary`],
  ['the recording in the footer', `Recorded ${f.recorded}: ${data.runs.length} runs over ${f.questions} questions`],
]

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

const server = process.env.MEASURELAYER_URL ? await useShared(process.env.MEASURELAYER_URL) : await serve()
const browser = await chromium.launch()

try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1200 } })
  await page.goto(server.url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelectorAll('.run').length > 0, null, { timeout: 60_000 })

  /* innerText, not textContent: the question is what a visitor is looking at. */
  const seen = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ')
  const missing = CLAIMS.filter(([, x]) => !seen.includes(x.replace(/\s+/g, ' ')))
  if (missing.length > 0) {
    fail(
      `${missing.length} of ${CLAIMS.length} figures the page should state are not on it`,
      missing.map(([what, x]) => `${what}: expected ${JSON.stringify(x)}`).join('; '),
    )
  } else {
    console.log(`  ok      ${CLAIMS.length} figures on the page are what the committed runs produce`)
  }

  /* ---- the headline, which index.html says this gate holds ---- */
  const shipped = await page.evaluate(() => document.querySelector('[data-headline]')?.textContent?.trim() ?? '')
  const readmeHeadline = (readFileSync(resolve(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n').match(/^###\s+(.+)$/m)?.[1] ?? '').trim()
  if (!shipped) fail('the page ships no headline in [data-headline]', 'A reader whose bundle never arrives gets nothing at all.')
  else if (shipped !== readmeHeadline) fail('the markup headline and the README headline are different sentences', `page:   ${JSON.stringify(shipped)}\n      README: ${JSON.stringify(readmeHeadline)}`)
  else console.log(`  ok      the shipped headline is the README's: ${JSON.stringify(shipped)}`)

  /* ---- the comparison ---- */
  const columns = await page.evaluate(() =>
    [...document.querySelectorAll('.arm')]
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
      .map((arm) => ({
        name: arm.querySelector('.arm__name')?.textContent?.trim() ?? '',
        verdicts: [...arm.querySelectorAll('.verdict')].map((x) => x.textContent?.trim() ?? ''),
      })),
  )

  if (columns.length !== CONDITIONS.length) {
    fail(`the page draws ${columns.length} columns and the comparison has ${CONDITIONS.length}`)
  } else {
    /* The question the page opens on, which is the comparison it is about. */
    const opensOn = await page.evaluate(() => (document.querySelector('#question') as HTMLSelectElement).value)
    for (const [i, condition] of CONDITIONS.entries()) {
      const recorded = data.runs.filter((r) => !r.greedy && r.question === opensOn && r.condition === condition).sort((a, b) => a.seed - b.seed)
      const want = recorded.map((r) => (r.correct ? 'right' : 'wrong'))
      const got = columns[i].verdicts
      if (got.join(',') !== want.join(',')) {
        fail(
          `column ${i + 1} on screen does not show ${condition}'s recorded verdicts for ${opensOn}`,
          `page:     ${got.join(', ') || 'nothing'}\n      recorded: ${want.join(', ')}\n      The columns are read left to right on screen, so one CSS order property would land here.`,
        )
      }
    }
    if (failed === 0) {
      const right = columns.map((c, i) => `${CONDITIONS[i]} ${c.verdicts.filter((v) => v === 'right').length} of ${c.verdicts.length}`).join(', ')
      console.log(`  ok      the comparison is drawn for ${opensOn}: ${right}`)
    }
  }

  /* ---- both texts, because the claim is that they are indistinguishable ---- */
  const texts = await page.evaluate(() => [...document.querySelectorAll('#texts pre')].map((x) => x.textContent?.trim() ?? ''))
  if (texts.length !== 2) {
    fail(`the page shows ${texts.length} of the two texts`, 'The finding is that they are indistinguishable, which a reader cannot check against one of them.')
  } else if (texts[0] !== data.glossary.trim() || texts[1] !== data.ontology.trim()) {
    fail('the texts on the page are not the texts the runs were given', 'A reader comparing them is comparing something else.')
  } else {
    console.log(`  ok      both texts are on the page, whole, ${texts[0].length.toLocaleString()} and ${texts[1].length.toLocaleString()} characters`)
  }

  /* Every question in the picker, not only the one it opens on. */
  const options = await page.evaluate(() => document.querySelectorAll('#question option').length)
  if (options !== f.questions) fail(`the picker offers ${options} questions and the runs cover ${f.questions}`)
  else console.log(`  ok      all ${options} recorded questions are in the picker`)

  await page.close()
} finally {
  await browser.close()
  server.stop()
}

if (failed > 0) {
  console.error('\nA page that states the right percentages and draws the wrong columns is worse than one that states nothing.')
  process.exit(1)
}

console.log("page: every figure is the runs', the columns are the conditions, and both texts are on it")
