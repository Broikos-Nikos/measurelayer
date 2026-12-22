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
 *
 * ## What this gate can and cannot see, stated rather than implied
 *
 * Eleven ways past earlier versions of this check were found by audit, and each
 * one is covered: reordering by markup or by `order`, at any of three widths;
 * `display: none`; `visibility: hidden`, including on a verdict word alone;
 * zero width, with clipped content; `opacity: 0` anywhere up the tree; a box
 * moved outside the page; transparent text; `clip-path`; and an `::after`
 * overlay. The last three are caught by a hit test at the centre of each piece
 * of text, which asks whether that element is the topmost thing there.
 *
 * CSS has more ways to hide a box than a gate is worth chasing, and this is
 * where the chasing stops. A reader of this file should know the remaining
 * shape of the gap: anything that leaves the element topmost at its centre and
 * its text coloured, while making it unreadable some other way, is not caught
 * here. A screenshot comparison would be the next step, and it costs more than
 * it is worth for a page whose figures are held by four other gates.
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

  /* ---- the comparison ----
   *
   * Six ways past the first version of this check, every one of them found by
   * the audit and every one now closed:
   *
   *   one CSS order property swapping two columns, which passed because the
   *     question it opens on has identical verdicts in both and the column
   *     names were never compared;
   *   display: none on a column, whose rect sorts first at zero while
   *     textContent still reads it;
   *   the same column at zero width;
   *   the totals row labels swapped, so the page credited the glossary with the
   *     ontology's score;
   *   the order changed at phone width only, which a check at one width cannot
   *     see;
   *   the picker hidden.
   *
   * So each column is held to its own condition by name, each must be visible
   * and of real width, the table rows are held with their labels, and all of it
   * is read at 390 as well as at 1280.
   */
  const readColumns = async () =>
    page.evaluate(() => {
      /* Opacity multiplies down the tree, so a column faded to nothing by an
         ancestor is invisible while its own style says 1. */
      const effectiveOpacity = (node: Element): number => {
        let value = 1
        let at: Element | null = node
        while (at) {
          value *= Number(getComputedStyle(at).opacity || '1')
          at = at.parentElement
        }
        return value
      }
      /** The alpha of a computed colour, 1 when it has none. */
      const alphaOf = (colour: string): number => {
        const parts = colour.match(/[\d.]+/g)
        return parts && parts.length > 3 ? Number(parts[3]) : 1
      }

      /**
       * Is this element's own text the topmost thing at its centre?
       *
       * The audit covered a column with an ::after overlay and clipped another
       * with clip-path, and both passed every geometric check: the box is where
       * it should be, the right size, opaque, and the reader sees a black
       * rectangle. A hit test is the only cheap answer to "is this on top".
       */
       const onTop = (node: Element): boolean => {
        let box = node.getBoundingClientRect()
        if (box.width < 1 || box.height < 1) return false
        /*
         * elementFromPoint only answers inside the viewport, and at phone width
         * the columns stack so the second and third sit below it. The first
         * version of this check reported both as hidden on a correct page,
         * which is a gate inventing a finding: scroll the element into view,
         * test, and put the scroll back.
         */
        const was = window.scrollY
        if (box.top < 0 || box.bottom > window.innerHeight) {
          window.scrollTo({ top: Math.max(0, was + box.top - window.innerHeight / 2 + box.height / 2), behavior: 'instant' as ScrollBehavior })
          box = node.getBoundingClientRect()
        }
        const y = Math.min(Math.max(box.top + box.height / 2, 1), window.innerHeight - 1)
        const hit = document.elementFromPoint(box.left + box.width / 2, y)
        window.scrollTo({ top: was, behavior: 'instant' as ScrollBehavior })
        /*
         * The element itself or something inside it, never an ancestor. The
         * first version allowed `hit.contains(node)`, which made any ancestor
         * count as on top: an ::after overlay on the column belongs to the
         * column, elementFromPoint returns the column rather than the
         * pseudo-element, and every piece of text inside it passed while a
         * reader saw a black rectangle.
         */
        return !!hit && node.contains(hit)
      }

      /* A thing a reader cannot see, however it was hidden. */
      const unseen = (node: Element): boolean => {
        const style = getComputedStyle(node)
        const box = node.getBoundingClientRect()
        return (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          effectiveOpacity(node) < 0.05 ||
          alphaOf(style.color) < 0.05 ||
          box.width < 1 ||
          box.height < 1 ||
          box.right < 0 ||
          box.left > document.documentElement.scrollWidth ||
          !onTop(node)
        )
      }
      return [...document.querySelectorAll('#arms .arm')]
        .map((arm) => {
          const box = arm.getBoundingClientRect()
          const style = getComputedStyle(arm)
          return {
            name: arm.querySelector('.arm__name')?.textContent?.trim() ?? '',
            verdicts: [...arm.querySelectorAll('.verdict')].map((x) => x.textContent?.trim() ?? ''),
            /* The evidence, not only the word. A page showing the glossary's
               query in the schema column, or the gold answer under every wrong
               verdict, passed every check until the audit read the cards. */
            queries: [...arm.querySelectorAll('.sql')].map((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim()),
            answers: [...arm.querySelectorAll('.answer')].map((x) => (x.textContent ?? '').trim()),
            /* Every part of a card a reader reads, each checked for being
               readable at all: a verdict set to visibility hidden still reads
               back through textContent. */
            unseenParts: ['.arm__name', '.verdict', '.answer', '.sql'].flatMap((sel) => [...arm.querySelectorAll(sel)].filter(unseen).map(() => sel)),
            left: box.left,
            top: box.top,
            width: Math.round(box.width),
            height: Math.round(box.height),
            /* A column collapsed with width: 0 still reports its padding, 32
               pixels of it here, so "invisible" is not enough. Clipped content
               is the signal: scrollWidth past clientWidth means the reader is
               being shown part of a column. */
            clipped: arm.scrollWidth > arm.clientWidth + 1,
            hidden: unseen(arm),
            offscreen: box.right < 0 || box.left > document.documentElement.scrollWidth,
            opacity: effectiveOpacity(arm),
          }
        })
        /* Reading order, which is top before left. At phone width the columns
           stack and share a left edge, so sorting by left alone kept document
           order and an `order` property applied only on phones was invisible. */
        .sort((a, b) => (Math.abs(a.top - b.top) > 4 ? a.top - b.top : a.left - b.left))
    })

  const NAMES: Record<string, string> = { schema: 'the schema alone', glossary: 'the markdown glossary', ontology: 'the ontology' }

/** The answer as src/main.ts renders it, so the two can be compared. */
const answerText = (r: { error: string | null; rows: unknown[][] | null }): string => {
  if (r.error) return `SQL error: ${r.error}`
  if (!r.rows || r.rows.length === 0) return 'no rows'
  if (r.rows.length === 1 && r.rows[0].length === 1) return String(r.rows[0][0])
  if (r.rows[0].length === 1) return r.rows.map((x) => String(x[0])).join(', ')
  return r.rows.map((x) => x.join(' | ')).join('; ')
}

  for (const width of [1400, 768, 390]) {
    await page.setViewportSize({ width, height: 1200 })
    await page.waitForTimeout(150)
    const columns = await readColumns()

    if (columns.length !== CONDITIONS.length) {
      fail(`at ${width} the page draws ${columns.length} columns and the comparison has ${CONDITIONS.length}`)
      continue
    }

    const invisible = columns.filter((c) => c.hidden)
    if (invisible.length > 0) {
      fail(
        `at ${width}, ${invisible.length} of the ${columns.length} columns is not visible`,
        invisible.map((c) => `${JSON.stringify(c.name)} ${c.width} by ${c.height}`).join('; ') + '. A column a reader cannot see is a comparison with a column missing.',
      )
      continue
    }

    /* And of a real width, which is the other way to hide one. */
    const faded = columns.filter((c) => c.opacity < 0.05 || c.offscreen)
    if (faded.length > 0) {
      fail(
        `at ${width}, ${faded.length} of the ${columns.length} columns is faded out or off the page`,
        faded.map((c) => `${JSON.stringify(c.name)} opacity ${c.opacity.toFixed(2)}${c.offscreen ? ', outside the page' : ''}`).join('; '),
      )
      continue
    }

    const widest = Math.max(...columns.map((c) => c.width))
    const narrow = columns.filter((c) => c.width * 2 < widest || c.clipped)
    if (narrow.length > 0) {
      fail(
        `at ${width}, ${narrow.length} of the ${columns.length} columns is collapsed`,
        narrow.map((c) => `${JSON.stringify(c.name)} ${c.width} wide against ${widest}${c.clipped ? ', content clipped' : ''}`).join('; ') +
          '. A column squeezed to its padding is a column nobody reads.',
      )
      continue
    }

    const opensOn = await page.evaluate(() => (document.querySelector('#question') as HTMLSelectElement).value)
    for (const [i, condition] of CONDITIONS.entries()) {
      const column = columns[i]
      /* By name, not by position alone: two columns with the same verdicts are
         otherwise free to swap. */
      if (column.name !== NAMES[condition]) {
        fail(
          `at ${width} the column in position ${i + 1} is ${JSON.stringify(column.name)} and should be ${JSON.stringify(NAMES[condition])}`,
          'One order property in the stylesheet moves a column, and the order left to right is what the reader reads.',
        )
        continue
      }
      const recorded = data.runs.filter((r) => !r.greedy && r.question === opensOn && r.condition === condition).sort((a, b) => a.seed - b.seed)
      const want = recorded.map((r) => (r.correct ? 'right' : 'wrong'))
      if (column.verdicts.join(',') !== want.join(',')) {
        fail(
          `at ${width} the ${condition} column does not show its recorded verdicts for ${opensOn}`,
          `page:     ${column.verdicts.join(', ') || 'nothing'}\n      recorded: ${want.join(', ')}`,
        )
        continue
      }

      /* The evidence under each verdict. */
      const wantQueries = recorded.map((r) => r.sql.replace(/\s+/g, ' ').trim())
      if (column.queries.join(' || ') !== wantQueries.join(' || ')) {
        const at = column.queries.findIndex((q, j) => q !== wantQueries[j])
        fail(
          `at ${width} the ${condition} column shows a query that run did not write`,
          `page:     ${(column.queries[at] ?? 'nothing').slice(0, 150)}\n      recorded: ${(wantQueries[at] ?? 'nothing').slice(0, 150)}`,
        )
      }

      const wantAnswers = recorded.map((r) => answerText(r))
      if (column.answers.join(' || ') !== wantAnswers.join(' || ')) {
        const at = column.answers.findIndex((a, j) => a !== wantAnswers[j])
        fail(
          `at ${width} the ${condition} column shows an answer that run did not return`,
          `page:     ${(column.answers[at] ?? 'nothing').slice(0, 120)}\n      recorded: ${(wantAnswers[at] ?? 'nothing').slice(0, 120)}`,
        )
      }

      if (column.unseenParts.length > 0) {
        fail(
          `at ${width}, ${column.unseenParts.length} part${column.unseenParts.length === 1 ? '' : 's'} of the ${condition} column cannot be seen`,
          [...new Set(column.unseenParts)].join(', ') + '. A verdict hidden with visibility still reads back through textContent.',
        )
      }
    }

    /* The picker, which is the only way to reach the other 39 questions. */
    const picker = await page.evaluate(() => {
      const el = document.querySelector('#question') as HTMLSelectElement | null
      if (!el) return null
      const box = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      return { options: el.options.length, hidden: style.display === 'none' || style.visibility === 'hidden' || box.width < 1 || box.height < 1 }
    })
    if (!picker || picker.hidden) fail(`at ${width} the question picker is not visible`, 'It is the only way to reach the other questions.')
    else if (picker.options !== f.questions) fail(`at ${width} the picker offers ${picker.options} questions and the runs cover ${f.questions}`)

    /* The totals table, held with its labels rather than as a row of numbers. */
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll('#totals tbody tr')].map((tr) => ({
        label: tr.querySelector('th')?.textContent?.trim() ?? '',
        cells: [...tr.querySelectorAll('td')].map((td) => td.textContent?.trim() ?? ''),
      })),
    )
    if (rows.length !== CONDITIONS.length) {
      fail(`at ${width} the totals table has ${rows.length} rows and there are ${CONDITIONS.length} conditions`)
    } else {
      for (const [i, condition] of CONDITIONS.entries()) {
        const want = [String(f[condition].runs), String(f[condition].correct), String(f.percent[condition]), String(f[condition].errors)]
        if (rows[i].label !== NAMES[condition]) {
          fail(`at ${width} totals row ${i + 1} is labelled ${JSON.stringify(rows[i].label)} and should be ${JSON.stringify(NAMES[condition])}`, 'Swapping two labels credits one condition with the other\u2019s score.')
        } else if (rows[i].cells.join(',') !== want.join(',')) {
          fail(`at ${width} the ${condition} row says ${rows[i].cells.join(', ')} and the runs say ${want.join(', ')}`)
        }
      }
    }

    if (failed === 0) {
      console.log(`  ok      at ${width}: three visible columns in the order ${CONDITIONS.join(', ')}, their recorded verdicts, the picker, and the totals table with its labels`)
    }
  }

  await page.setViewportSize({ width: 1400, height: 1200 })
  await page.waitForTimeout(150)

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
