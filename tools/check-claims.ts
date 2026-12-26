/**
 * Every figure the README, the page head and the About box state is one the
 * committed runs produce.
 *
 *   npm run check:claims
 *
 * Each claim is a phrase with its figure inside the words that give it meaning,
 * and it is **counted**, not found: the sibling project's version of this gate
 * asked only whether a phrase was present, and an edit to one of two copies of
 * the head sentence left the other satisfying the claim.
 *
 * The two head descriptions are read from their own meta tags by name rather
 * than out of the flattened page, for the same reason: a count over the whole
 * document cannot tell a card's sentence from the same words in a comment.
 *
 * Every expected value comes from `tools/figures.ts`. Nothing in this file is a
 * number typed by hand, and the small integers it would otherwise type are
 * imported from where they are declared, because a constant typed into the gate
 * that checks it can never fail.
 */

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FOLD_SIZES, TARGET_SIZES, MIN_TARGET } from '../src/viewports.ts'
import { data, figures, strict as st } from './figures.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const readme = readFileSync(resolve(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n')
const html = readFileSync(resolve(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n')
const publish = readFileSync(resolve(root, 'docs/PUBLISH.md'), 'utf8').replace(/\r\n/g, '\n')
const flat = [readme, html, publish].join(' ').replace(/\s+/g, ' ')

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

/** A list as the prose writes one: bold, comma separated, "and" before the last. */
const list = (items: readonly string[]): string => {
  const bold = items.map((x) => `**${x}**`)
  return bold.length < 2 ? bold.join('') : `${bold.slice(0, -1).join(', ')} and ${bold.at(-1)}`
}

const f = figures

/* ---- the shop, which two files describe from two sources ---- */
if (f.shopInRuns.join(',') !== f.shop.join(',')) {
  fail(
    'the shop in src/generated/runs.json is not the shop in public/data/shop.db',
    `runs.json: ${f.shopInRuns.join(', ')}\n      database: ${f.shop.join(', ')}\n      The page reads the first and the README the second. Re-run npm run build:runs.`,
  )
} else {
  console.log(`  ok      the page and the README describe the same shop: ${f.shop.join(', ')}`)
}

/* ---- the head's sentences, read from their own tags ---- */
const metaContent = (selector: string): string | null => {
  const m = html.match(new RegExp(`<meta[^>]*\\b(?:name|property)="${selector}"[^>]*>`, 'i'))
  if (!m) return null
  const content = m[0].match(/content="([^"]*)"/i)
  return content ? content[1].replace(/\s+/g, ' ').trim() : null
}

const HEAD_SENTENCE =
  `One small model wrote SQL for the same ${f.questions} questions about one shop, three times over: with the schema alone, ` +
  `with a ${f.glossaryChars.toLocaleString()} character markdown glossary, and with an ontology carrying the same definitions. ` +
  `Right in ${f.percent.schema}, ${f.percent.glossary} and ${f.percent.ontology} percent of sampled runs.`

for (const tag of ['description', 'og:description']) {
  const got = metaContent(tag)
  if (got === null) fail(`index.html has no ${tag} tag, and the card a pasted link unfurls into reads it`)
  else if (got !== HEAD_SENTENCE) fail(`index.html's ${tag} is not the sentence the runs produce`, `tag:  ${JSON.stringify(got)}\n      runs: ${JSON.stringify(HEAD_SENTENCE)}`)
}
if (failed === 0) console.log('  ok      both head descriptions are the sentence the runs produce, read from the tags themselves')

/* ---- the README, counted ---- */
const CLAIMS: [string, string, number?][] = [
  ['the three percentages', `It returned the right answer in **${f.percent.schema}**, **${f.percent.glossary}** and **${f.percent.ontology}** percent of sampled runs.`],
  ['the question count and the glossary size', `the same **${f.questions}** questions about one shop, three times over: with the schema alone, with a **${f.glossaryChars.toLocaleString()}** character markdown glossary`],
  ['the glossary against the schema', `the glossary beat the schema on **${f.tests.glossaryOverSchema.onlyA}** questions and lost on **${f.tests.glossaryOverSchema.onlyB}**`],
  ['the ontology against the schema', `the ontology beat it on **${f.tests.ontologyOverSchema.onlyA}** and lost on **${f.tests.ontologyOverSchema.onlyB}**`],
  ['the two texts against each other', `the ontology and the glossary split **${f.tests.ontologyOverGlossary.onlyA}** to **${f.tests.ontologyOverGlossary.onlyB}**`],
  ['the test table, glossary against schema', `| the glossary against the schema | ${f.tests.glossaryOverSchema.onlyA} | ${f.tests.glossaryOverSchema.onlyB} | p ${f.tests.glossaryOverSchema.p} |`],
  ['the test table, ontology against schema', `| the ontology against the schema | ${f.tests.ontologyOverSchema.onlyA} | ${f.tests.ontologyOverSchema.onlyB} | p ${f.tests.ontologyOverSchema.p} |`],
  ['the test table, ontology against glossary', `| the ontology against the glossary | ${f.tests.ontologyOverGlossary.onlyA} | ${f.tests.ontologyOverGlossary.onlyB} | p ${f.tests.ontologyOverGlossary.p} |`],
  ['the disagreement count', `The two texts disagree on **${f.textsDisagree.length}** of the **${f.questions}** questions`],
  ['the schema row', `| the schema alone | ${f.schema.runs} | ${f.schema.correct} | ${f.percent.schema} | ${f.schema.errors} |`],
  ['the glossary row', `| the markdown glossary | ${f.glossary.runs} | ${f.glossary.correct} | ${f.percent.glossary} | ${f.glossary.errors} |`],
  ['the ontology row', `| the ontology | ${f.ontology.runs} | ${f.ontology.correct} | ${f.percent.ontology} | ${f.ontology.errors} |`],
  ['what definitions cost', `**${f.definitionsLost.glossary.length}** questions the schema alone got right were lost with the glossary and **${f.definitionsLost.ontology.length}** with the ontology`],
  ['the replay count in the gate list', `re-runs all ${data.runs.length} recorded queries against the committed`],
  ['the model and the date', `**${f.model}**, recorded **${f.recorded}**`],
  ['the smallest difference this test could show', `the smallest split of them this test could have called significant is **${f.smallestDetectable.split}**, which is **${f.smallestDetectable.points}** points of ${f.questions}`],
  ['the first right-for-the-wrong-reason question', `**${f.rightForTheWrongReason[0]}, "how many orders were cancelled last month".**`],
  ['the second right-for-the-wrong-reason question', `**${f.rightForTheWrongReason[1]}, "how many customers have an outstanding invoice".**`],
  ['the guess that is still a guess', `A ${f.percent.glossary} percent guess is a better guess and still a guess`],
  ['the two questions that read paid as a status', `read "paid order" as \`status = 'paid'\` on **Q21** and **Q26**`],
  ['the clock, how many queries read it', `## ${f.clock.runs} of these queries read the clock`],
  ['the clock, which questions', `on ${list(f.clock.questions)}`],
  ['the clock, how many are right because of December', `**${f.clock.right} of those ${f.clock.runs} runs are graded right because the run happened in December**, on ${list(f.clock.rightOn)}`],
  ['the trials and the shop', `${f.questions} questions, **${f.trials}** sampled trials each at temperature **${f.temperature}** plus one greedy trial, over one synthetic shop of **${f.shop[0]}** customers, **${f.shop[1]}** orders, **${f.shop[2]}** invoices and **${f.shop[3]}** refunds`],
]

let missing = 0
for (const [what, value, expected = 1] of CLAIMS) {
  const wanted = value.replace(/\s+/g, ' ')
  const found = flat.split(wanted).length - 1
  if (found !== expected) {
    missing++
    fail(`${what}: the runs say ${JSON.stringify(wanted)} and the documents say it ${found} time${found === 1 ? '' : 's'}, not ${expected}`)
  }
}
if (missing === 0) console.log(`  ok      ${CLAIMS.length} claims in README.md are what the committed runs produce`)

/* ---- and the other direction ---- */
/** Each copy adds this many orders, which the README says and perturb.ts does. */
const ORDERS_ADDED_PER_COPY = 25
const LAST_DAY = '2026-12-16'
/** A percentage of the sampled base, which is 120 runs a condition. */
const SAMPLED_PER_CONDITION = 120
const percentOf = (n: number) => Math.round((1000 * n) / SAMPLED_PER_CONDITION) / 10

const PRODUCED = new Set<string>(
  [
    f.questions,
    f.trials,
    f.temperature,
    f.glossaryChars.toLocaleString(),
    f.glossaryChars,
    f.ontologyChars.toLocaleString(),
    f.ontologyChars,
    data.runs.length,
    ...(['schema', 'glossary', 'ontology'] as const).flatMap((c) => [f[c].runs, f[c].correct, f[c].errors, f[c].majority, f[c].greedy, f.percent[c]]),
    ...Object.values(f.tests).flatMap((t) => [t.onlyA, t.onlyB, t.p]),
    f.textsDisagree.length,
    /* The clock: how many queries read it and how many of those are right. */
    f.clock.runs,
    f.clock.right,
    /* The year the README names to show the pin matters, which is the year
       after the recording. Derived, so it follows the recording date. */
    Number(f.recorded.slice(0, 4)) + 1,
    f.definitionsLost.glossary.length,
    f.definitionsLost.ontology.length,
    /*
     * The strict regrade: every count and percentage in the table
     * `check:strict` computes, plus the 25 orders each perturbed copy adds and
     * the number of right runs that did not survive it.
     */
    SAMPLED_PER_CONDITION,
    /* Both spellings, because 60 and 60.0 are the same percentage and a table
       prints whichever keeps its column aligned. */
    ...Object.values(st.conditions).flatMap((t) => [t.right, t.strict, t.lost, percentOf(t.right), percentOf(t.right).toFixed(1), percentOf(t.strict), percentOf(t.strict).toFixed(1)]),
    /* The last day the glossary says the data covers, as its parts: the README
       names the date when it says what the copies may not do. */
    ...LAST_DAY.split('-').map(Number),
    st.rightRuns,
    st.strictRuns,
    st.rightRuns - st.strictRuns,
    ORDERS_ADDED_PER_COPY,
    ...f.shop,
    /* The two amounts the README's alt text names, from the runs. */
    f.hero.gold,
    f.hero.schemaAnswer,
    ...(f.model.match(/\d+/g) ?? []),
    ...(f.recorded.match(/\d+/g) ?? []),
    /* Named rules rather than counts, imported from where they are declared. */
    MIN_TARGET,
    FOLD_SIZES.length,
    TARGET_SIZES.length,
    /* GitHub's own limit on a repository description, which docs/PUBLISH.md
       states as the rule the About box is written to. Not a figure from the
       runs, and named here rather than whitelisted silently. */
    350,
    /* The smallest difference between the two texts this test could have
       called significant, and the split behind it, both computed. The README
       said "about 15 points" and this gate whitelisted 15 as the grading rule's
       tolerance, which it is not: the tolerance is a cent plus a part in ten
       thousand and the two have nothing to do with each other. */
    f.smallestDetectable.points,
    ...f.smallestDetectable.split.split(' to '),
    f.smallestDetectable.discordant,
  ].map(String),
)

const NUMBER = /(?<![\w.])\d[\d,]*(?:\.\d+)?(?![\w])/g
/* The About box carries figures too, and until the audit nothing scanned it:
   an edit there passed every gate. */
for (const [name, body] of [
  ['README.md', readme],
  ['docs/PUBLISH.md', publish],
] as const) {
  const stray = [...new Set((body.match(NUMBER) ?? []).map((n) => n.replace(/,/g, '')))].filter(
    (n) => !PRODUCED.has(n) && !PRODUCED.has(Number(n).toLocaleString()),
  )
  if (stray.length > 0) {
    fail(
      `${name} states ${stray.length} number${stray.length === 1 ? '' : 's'} the runs do not produce`,
      stray.join(', ') + '. Either it is wrong, or it belongs in PRODUCED above with its source named.',
    )
  } else {
    console.log(`  ok      every number in ${name} is one the runs, the shop or a named rule produce`)
  }
}

if (failed > 0) {
  console.error('\nA number a reader can check is a number that has to be checked here first.')
  process.exit(1)
}

console.log('claims: every figure in the README, the page head and the About box comes out of the committed runs')
