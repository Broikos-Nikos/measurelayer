/**
 * The comparison begins on the first screen.
 *
 *   npm run check:fold
 *
 * The argument of this page is the difference between three columns: the same
 * question answered with the schema alone, with a markdown glossary and with an
 * ontology. A reader who arrives and sees only a headline has been handed three
 * percentages and asked to take the comparison on trust.
 *
 * Here from the first commit rather than after an audit, because three sibling
 * projects in this workspace shipped this page shape with the picture a thousand
 * pixels down and each needed a later pass to bring it back.
 *
 * At both widths the comparison's top is above the fold and at least 120 pixels
 * of it are on the first screen. A gate that asked only for the top passes on
 * one pixel, which is the same defect with a better number.
 */

import { chromium } from 'playwright'
import { FOLD_SIZES as SIZES, MIN_VISIBLE as WANT_VISIBLE } from '../src/viewports.ts'
import { serve, useShared } from './serve.ts'

/*
 * The three columns themselves, not the section that contains them. The section
 * is a heading, a request picker and the request before the columns start.
 * promptcost's first version of this gate measured the section and passed while
 * its picture was 86 pixels below the fold.
 */
const PICTURE = '#arms'

const server = process.env.MEASURELAYER_URL ? await useShared(process.env.MEASURELAYER_URL) : await serve()
const browser = await chromium.launch()

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

try {
  for (const viewport of SIZES) {
    const page = await browser.newPage({ viewport })
    await page.goto(server.url, { waitUntil: 'networkidle' })

    /* The columns are filled from the committed runs after the first paint, and
       a measurement taken before that is a measurement of an empty box. */
    await page.waitForFunction(() => document.querySelectorAll('.run').length > 0, null, { timeout: 60_000 })
    await page.waitForTimeout(300)

    const seen = await page.evaluate((selector) => {
      const picture = document.querySelector(selector)
      if (!picture) return null
      const r = picture.getBoundingClientRect()
      return { fold: window.innerHeight, top: Math.round(r.top + window.scrollY), height: Math.round(r.height) }
    }, PICTURE)

    if (!seen) {
      fail(`at ${viewport.width}x${viewport.height} there is no ${PICTURE} on the page`, 'This gate is reading the wrong element, which is how a sibling project\u2019s first version passed.')
      await page.close()
      continue
    }

    const visible = Math.max(0, seen.fold - seen.top)
    if (visible < WANT_VISIBLE) {
      fail(
        `at ${viewport.width}x${viewport.height} the comparison starts at ${seen.top} against a fold of ${seen.fold}`,
        `${visible} pixels of it are on the first screen and the rule is ${WANT_VISIBLE}. The page is one question answered three ways, and a reader who cannot see both answers has been given the conclusion instead.`,
      )
    } else {
      console.log(
        `  ok      ${viewport.width}x${viewport.height}  the comparison starts at ${seen.top} of ${seen.fold}, ${visible} of its ${seen.height} pixels on the first screen`,
      )
    }
    await page.close()
  }
} finally {
  await browser.close()
  server.stop()
}

if (failed > 0) {
  console.error('\nA comparison nobody scrolls to is a comparison the argument is missing.')
  process.exit(1)
}

console.log(`fold: the comparison begins on the first screen at ${SIZES.length} widths, with at least ${WANT_VISIBLE} pixels of it showing`)
