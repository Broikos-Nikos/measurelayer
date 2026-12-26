/**
 * Right on this shop, or right on any shop.
 *
 *   npm run check:strict
 *
 * `check:replay` asks whether the committed database still gives the recorded
 * rows and the recorded verdicts. It cannot ask whether a query is right,
 * because it replays on the one database the query was graded against, and a
 * wrong query can give the right number there. The audit of 22 December
 * regraded every right run on perturbed copies of the shop and found 28 of 207
 * sampled right verdicts right by coincidence. Examples it named: a query
 * counting this month's cancellations where the question asked for last
 * month's, equal that week; a query summing every order including cancelled
 * ones, with no refunds; two queries fanning out over refunds with a LEFT JOIN
 * and happening to meet the gold anyway.
 *
 * This gate is that regrade, computed here rather than quoted. For each of the
 * five copies built by `tools/perturb.ts`:
 *
 *   1. the stated rules are asserted on the copy, and a copy that breaks one is
 *      a failure of this gate rather than a perturbation to work around;
 *   2. every question's gold is recomputed by running its own `goldSql` on the
 *      copy, because the gold in the file is the answer on the committed shop
 *      and means nothing once the amounts move;
 *   3. every recorded query is run and graded against that recomputed gold.
 *
 * A run is **strictly right** when it is right on the committed shop and on all
 * five copies. A run right here and wrong on a copy was right about this data
 * rather than about the question.
 *
 * ## What it refuses
 *
 *   - a copy that breaks a stated rule;
 *   - a gold query that errors on a copy, or whose own result does not grade as
 *     its own gold there;
 *   - a gold query that reads a clock the pin does not reach, which would make
 *     the recomputed gold depend on the day this runs;
 *   - a question whose gold is the same on all five copies **is not a failure**:
 *     it is named, because for that question this gate tests nothing and a
 *     reader should know which questions carry the weight;
 *   - strict counts that disagree with the ones the README publishes.
 *
 * ## What it does not do
 *
 * It does not replace the page's headline. The published 26, 71 and 76 percent
 * are counts of right on the committed shop, the broikos.gr article quotes
 * them, and changing what the headline means without saying so would leave an
 * article contradicted by the repository it links to. The strict counts stand
 * beside them.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { data, CONDITIONS, type Condition, type Question } from './figures.ts'
import { RESIDUAL_CLOCK, gradeAgainst, pinClock, runnerFor } from './grading.ts'
import { buildCopies, LAST_DAY } from './perturb.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

/**
 * The rules a copy must still obey, each with the sentence that states it.
 * Every one of these queries must return no rows.
 */
const STATED: { why: string; sql: string }[] = [
  {
    why: "the schema's CHECK on orders.status",
    sql: "SELECT id FROM orders WHERE status NOT IN ('pending','paid','shipped','delivered','cancelled')",
  },
  {
    why: "the schema's UNIQUE on invoices.order_id",
    sql: 'SELECT order_id FROM invoices GROUP BY order_id HAVING COUNT(*) > 1',
  },
  {
    why: 'the glossary: orders with status paid, shipped or delivered are paid orders',
    sql: "SELECT o.id FROM orders o WHERE o.status IN ('paid','shipped','delivered') AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.order_id = o.id AND i.paid = 1)",
  },
  {
    why: 'the glossary: a cancelled order never counts in sales, and gross sales sums paid orders',
    sql: "SELECT o.id FROM orders o WHERE o.status = 'cancelled' AND EXISTS (SELECT 1 FROM invoices i WHERE i.order_id = o.id AND i.paid = 1)",
  },
  {
    why: `the glossary: the data ends on ${LAST_DAY}`,
    sql: `SELECT id FROM orders WHERE order_date > '${LAST_DAY}'`,
  },
  {
    why: 'every order belongs to a customer that exists',
    sql: 'SELECT o.id FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE c.id IS NULL',
  },
  {
    why: 'every invoice and refund belongs to an order that exists',
    sql: 'SELECT i.id FROM invoices i LEFT JOIN orders o ON o.id = i.order_id WHERE o.id IS NULL UNION ALL SELECT r.id FROM refunds r LEFT JOIN orders o2 ON o2.id = r.order_id WHERE o2.id IS NULL',
  },
]

const sameGold = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** The gold a question has on one database, recomputed from its own query. */
const goldOn = (run: ReturnType<typeof runnerFor>, q: Question): { gold: unknown; error: string | null } => {
  const got = run(q.goldSql)
  if (got.error || !got.rows) return { gold: null, error: got.error ?? 'no rows' }
  if (q.kind === 'scalar') {
    const cell = got.rows.length === 1 ? got.rows[0][0] : undefined
    return cell === undefined ? { gold: null, error: 'the gold query did not return one row' } : { gold: cell, error: null }
  }
  return { gold: got.rows.map((r) => r[0]), error: null }
}

const byId = new Map(data.questions.map((q) => [q.id, q]))

/* ---- the gold queries may not read a clock the pin cannot reach ---- */
for (const q of data.questions) {
  const residual = pinClock(q.goldSql).match(RESIDUAL_CLOCK)
  if (residual) {
    fail(`${q.id}: the gold query reads a clock the pin does not reach, ${JSON.stringify(residual[0])}`, 'Recomputing gold on a copy would then depend on the day this gate runs.')
  }
}

const copies = buildCopies()
console.log(`  ok      ${copies.length} copies built: ${copies.map((c) => `${c.recipe.n}/${c.recipe.seed}/${c.hash}`).join('  ')}`)

/* ---- the committed shop, which is where "right" is defined today ---- */
const shop = new DatabaseSync(resolve(root, 'public/data/shop.db'), { readOnly: true })
const runShop = runnerFor(shop)
const goldHere = new Map<string, unknown>()
for (const q of data.questions) {
  const { gold, error } = goldOn(runShop, q)
  if (error) fail(`${q.id}: the gold query does not run on the committed shop`, error)
  else goldHere.set(q.id, gold)
}

/* ---- every copy ---- */
const strict = new Map<string, boolean>(data.runs.map((r) => [`${r.question}|${r.condition}|${r.seed}|${r.temp}`, true]))
const moved = new Map<string, number>(data.questions.map((q) => [q.id, 0]))

for (const { recipe, file, hash } of copies) {
  const db = new DatabaseSync(file, { readOnly: true })
  const run = runnerFor(db)

  for (const rule of STATED) {
    const broken = run(rule.sql)
    if (broken.error) fail(`copy ${recipe.n}: the rule query itself failed`, `${rule.why}\n      ${broken.error}`)
    else if (broken.rows && broken.rows.length > 0) {
      fail(`copy ${recipe.n} breaks a rule the data states: ${rule.why}`, `${broken.rows.length} row${broken.rows.length === 1 ? '' : 's'}, first ${JSON.stringify(broken.rows[0])}`)
    }
  }

  const gold = new Map<string, unknown>()
  for (const q of data.questions) {
    const got = goldOn(run, q)
    if (got.error) {
      fail(`${q.id}: the gold query does not run on copy ${recipe.n} (${hash})`, got.error)
      continue
    }
    gold.set(q.id, got.gold)
    if (!gradeAgainst(q.kind, got.gold, q.kind === 'scalar' ? [[got.gold]] : (got.gold as unknown[]).map((v) => [v]))) {
      fail(`${q.id}: the gold query's own result does not grade as its gold on copy ${recipe.n}`)
    }
    if (!sameGold(got.gold, goldHere.get(q.id))) moved.set(q.id, (moved.get(q.id) ?? 0) + 1)
  }

  for (const r of data.runs) {
    const key = `${r.question}|${r.condition}|${r.seed}|${r.temp}`
    if (!strict.get(key)) continue
    const q = byId.get(r.question)
    if (!q || !gold.has(q.id)) continue
    const got = run(r.sql)
    if (!gradeAgainst(q.kind, gold.get(q.id), got.rows)) strict.set(key, false)
  }
  db.close()
}

/*
 * ---- the counts ----
 *
 * Only runs that were right here can be strictly right. The map above starts
 * with every run in it, because a run is eliminated by a copy rather than
 * admitted by one, and the first version of this summary counted what was left
 * in the map: with the grading rule deliberately widened it reported 345 runs
 * "right on all five" out of 277 right ones, a number larger than its own
 * denominator. A total that can exceed its base is not a total.
 */
/*
 * The sampled runs, which is the base every published figure uses: three seeds
 * at temperature 0.7, 120 per condition, with the greedy run excluded.
 *
 * The first version of this gate counted all 480 runs, reported 41 right of 160
 * for schema and put 25.6% beside the page's 26%. Two percentages of two
 * different denominators, one under the other, is the error this repository
 * keeps finding in other people's work, and it was the auditor's sampled 31, 85
 * and 91 that showed it: those are counts over 120, not 160.
 */
const sampled = data.runs.filter((r) => !r.greedy)
const rightHere = (c: Condition) => sampled.filter((r) => r.condition === c && r.correct)

const table: Record<string, { right: number; strict: number; lost: number }> = {}
const rightKeys = new Set(sampled.filter((r) => r.correct).map((r) => `${r.question}|${r.condition}|${r.seed}|${r.temp}`))
for (const c of CONDITIONS) {
  const right = rightHere(c)
  const kept = right.filter((r) => strict.get(`${r.question}|${r.condition}|${r.seed}|${r.temp}`))
  table[c] = { right: right.length, strict: kept.length, lost: right.length - kept.length }
}

for (const c of CONDITIONS) {
  const t = table[c]
  const total = sampled.filter((r) => r.condition === c).length
  console.log(
    `  ok      ${c.padEnd(9)} right ${String(t.right).padStart(3)} of ${total} (${((100 * t.right) / total).toFixed(1)}%), strictly right ${String(t.strict).padStart(3)} (${((100 * t.strict) / total).toFixed(1)}%), lost on a copy ${t.lost}`,
  )
}

const untested = [...moved].filter(([, n]) => n === 0).map(([id]) => id)
console.log(
  untested.length === 0
    ? '  ok      every question has a copy that moves its gold, so every question is tested'
    : `  --      ${untested.length} question${untested.length === 1 ? '' : 's'} whose gold no copy moves, where this gate tests nothing: ${untested.join(', ')}`,
)

/*
 * ---- the generated file the rest of the repository reads ----
 *
 * The page and `check:claims` need these counts, and neither can afford to
 * build five databases to get them: the page runs in a browser and the claims
 * gate runs on every build. So the counts are written once into
 * `src/generated/strict.json` by `npm run strict:write`, and this gate refuses
 * a file that does not match what it just computed. A generated file nobody
 * checks is a number somebody typed.
 */
const generated = resolve(root, 'src/generated/strict.json')
const computed = {
  copies: copies.map((c) => ({ n: c.recipe.n, seed: c.recipe.seed, hash: c.hash })),
  conditions: Object.fromEntries(CONDITIONS.map((c) => [c, table[c]])),
  rightRuns: sampled.filter((r) => r.correct).length,
  strictRuns: [...strict].filter(([k, kept]) => kept && rightKeys.has(k)).length,
  untested,
}
const asText = JSON.stringify(computed, null, 2) + '\n'
if (process.argv.includes('--write')) {
  writeFileSync(generated, asText)
  console.log('  ok      wrote src/generated/strict.json')
} else if (!existsSync(generated)) {
  fail('src/generated/strict.json does not exist', 'Run npm run strict:write once, and commit it.')
} else if (readFileSync(generated, 'utf8') !== asText) {
  fail('src/generated/strict.json is not what this gate computes', 'Run npm run strict:write and read the diff before committing it.')
}

/*
 * ---- and the README has to carry the same numbers, cell by cell ----
 *
 * The first version of this check read one sentence, "strictly right: schema
 * 21, glossary 72, ontology 81", and nothing else. The table above that
 * sentence has three rows and the other two were guarded by nothing: the
 * auditor changed "right here, wrong on a copy" from 13 to 12 and from 10 to
 * 11, and `check:strict`, `check:claims` and `npm run check` all exited 0,
 * because this gate compared only the strict row and the claims gate asks
 * whether a number appears somewhere among the figures rather than whether it
 * is in the right place. That is the set rather than position class the audit
 * of 22 December raised as M5, and it is the second time it has turned up.
 *
 * So the whole table is read by position: every row, every column, every cell,
 * both counts and both percentages.
 */
/** Right runs that no longer count, which is the number a reader remembers. */
const computedLost = () => sampled.filter((r) => r.correct).length - [...strict].filter(([k, kept]) => kept && rightKeys.has(k)).length

const readme = resolve(root, 'README.md')
const text = readFileSync(readme, 'utf8')
const SAMPLED_PER_CONDITION = sampled.filter((r) => r.condition === 'schema').length
const pc = (n: number) => (Math.round((1000 * n) / SAMPLED_PER_CONDITION) / 10).toFixed(1)

const row = (label: string): string[] | null => {
  const line = text.split(/\r?\n/).find((l) => l.trimStart().startsWith(`| ${label} |`))
  return line ? line.split('|').slice(2, 5).map((c) => c.trim()) : null
}

const wanted: Record<string, string[]> = {
  'right on this shop': CONDITIONS.map((c) => `${table[c].right} of ${SAMPLED_PER_CONDITION}, ${pc(table[c].right)}%`),
  'strictly right': CONDITIONS.map((c) => `${table[c].strict}, ${pc(table[c].strict)}%`),
  'right here, wrong on a copy': CONDITIONS.map((c) => String(table[c].lost)),
}

let cells = 0
for (const [label, want] of Object.entries(wanted)) {
  const got = row(label)
  if (!got) {
    fail(`the README has no "${label}" row in the strict table`, 'Every row of that table is a claim, so every row is held here.')
    continue
  }
  for (let i = 0; i < want.length; i++) {
    cells++
    if (got[i] !== want[i]) {
      fail(`the README's "${label}" row says ${JSON.stringify(got[i])} for ${CONDITIONS[i]} and this gate computes ${JSON.stringify(want[i])}`)
    }
  }
}
/*
 * The header row, STR-A2. Reading the cells by position and not the labels
 * over them leaves the table sayable backwards: swap the header to glossary,
 * schema, ontology with every number left where it is and the table claims the
 * glossary had 31 right, with every gate green. The columns are named here in
 * the order this gate computes them.
 */
/* Found by its position above the rows rather than by its own text, so a
   header that has been edited is reported as what it now says rather than as
   missing. */
const lines = text.split(/\r?\n/)
const firstRow = lines.findIndex((l) => l.trimStart().startsWith('| right on this shop |'))
const header = firstRow > 1 ? lines[firstRow - 2] : undefined
const headerWanted = `| | ${CONDITIONS.join(' | ')} |`
if (!header || header.trim() !== headerWanted) {
  fail(`the strict table's header is ${JSON.stringify(header?.trim() ?? 'missing')} and this gate reads its columns as ${JSON.stringify(headerWanted)}`, 'Cells read by position mean nothing if the labels over them can move.')
} else cells += 3

/*
 * Figures written as words, STR-A3, which is the C4 class of 22 December: a
 * number a reader takes away is still a number when it is spelled. "One in
 * six" and "nearly a third" both passed every gate while the digits around
 * them were held, and "one in three" passed as well.
 */
/* A phrase can sit across a line break, so words are looked for in the text
   with its whitespace collapsed, the way check:claims reads it. */
const flat = text.replace(/\s+/g, ' ')
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const lostShare = computedLost() / sampled.filter((r) => r.correct).length
const oneIn = `one in ${WORDS[Math.round(1 / lostShare)] ?? Math.round(1 / lostShare)}`
cells += 1
if (!flat.includes(oneIn)) {
  fail(`the README does not say ${JSON.stringify(oneIn)}`, `${computedLost()} of ${sampled.filter((r) => r.correct).length} right runs is one in ${(1 / lostShare).toFixed(2)}, and a figure spelled out is still a figure.`)
}
const schemaShare = table.schema.lost / table.schema.right
cells += 1
if (!(schemaShare > 0.28 && schemaShare <= 1 / 3) || !flat.includes('nearly a third')) {
  fail(`the README says "nearly a third" of the schema's right runs and this gate computes ${table.schema.lost} of ${table.schema.right}, ${(100 * schemaShare).toFixed(1)}%`, 'Either the words or the number moved. A third is 33.3%, and nearly a third is read here as between 28 and 33.3.')
}

const sentence = /strictly right[^.]*?schema (\d+), glossary (\d+), ontology (\d+)/i.exec(text)
if (!sentence) {
  fail('the README no longer states the strict counts in a sentence', 'The table is held above; the sentence under it is what a reader quotes.')
} else {
  cells += 3
  const want = [table.schema.strict, table.glossary.strict, table.ontology.strict].join()
  const got = [sentence[1], sentence[2], sentence[3]].map(Number).join()
  if (want !== got) fail(`the README's sentence says strictly right ${got.split(',').join(', ')} and this gate counts ${want.split(',').join(', ')}`)
}
const lost = /(\d+) of the (\d+) right/i.exec(text)
if (!lost) {
  fail('the README no longer says how many right runs were lost', 'It is the number a reader remembers, so it is held too.')
} else {
  cells += 2
  const wantLost = [computedLost(), sampled.filter((r) => r.correct).length].join()
  const gotLost = [Number(lost[1]), Number(lost[2])].join()
  if (wantLost !== gotLost) fail(`the README says ${lost[1]} of the ${lost[2]} right runs and this gate counts ${wantLost.split(',').join(' of ')}`)
}
if (failed === 0) console.log(`  ok      all ${cells} numbers in the README's strict table and the sentences under it are the ones this gate computes`)

if (failed > 0) {
  console.error('\nA measure that only holds on the database it was graded against is a measure of that database.')
  process.exit(1)
}
console.log(`strict: ${sampled.filter((r) => r.correct).length} right sampled runs regraded on ${copies.length} perturbed shops, ${[...strict].filter(([k, kept]) => kept && rightKeys.has(k)).length} of them right on all five`)
