/**
 * Every recorded answer, and every "correct" on the page, is one the committed
 * database still gives.
 *
 *   npm run check:replay
 *
 * The page shows 360 queries a model wrote, the rows each returned and whether
 * each was right. Those rows were recorded by the bench against its own copy of
 * the shop. This gate runs every one of those queries again against the
 * database committed here, and it does two things with the result.
 *
 *   1. **The rows.** Compared with the recording, capped at the first 20,
 *      because the bench recorded `rows[:20]` and a query returning more was
 *      stored short. Comparing 32 rows with a recording of 20 was this gate's
 *      first version, and it reported eight failures against a database that
 *      was correct.
 *   2. **The grading.** The bench's own rule, reimplemented here, run over the
 *      full result set, and the answer compared with the `correct` flag the
 *      recording carries. That is the stronger half: it checks the judgement
 *      the whole page rests on, not only the data under it.
 *
 * The bench's rule, from `m25b.py`:
 *
 *   - a scalar question is right when the query returned exactly one row and
 *     any cell in it matches the gold within `0.011 + 1e-4 * |gold|`, which is
 *     a cent plus a part in ten thousand;
 *   - a list question is right when the set of values in any one column equals
 *     the gold set. Order does not matter and neither does which column it is.
 *
 * Reimplementing it rather than trusting the flag is the point. The page says
 * 26, 71 and 76 percent, and those percentages are counts of that flag.
 *
 * ## And the gold answers
 *
 * Every question's gold SQL runs too, and its result must grade as correct
 * against its own gold. That makes "right" on this page mean "equals what this
 * committed database says", rather than "equals a number somebody typed".
 */

import { DatabaseSync } from 'node:sqlite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { data, type Question } from './figures.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** The bench stored the first 20 rows of every result. */
const RECORDED_ROWS = 20

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

const db = new DatabaseSync(resolve(root, 'public/data/shop.db'), { readOnly: true })

const run = (sql: string): { rows: unknown[][] | null; error: string | null } => {
  try {
    const stmt = db.prepare(sql)
    stmt.setReadBigInts(false)
    return { rows: (stmt.all() as Record<string, unknown>[]).map((r) => Object.values(r)), error: null }
  } catch (e) {
    return { rows: null, error: e instanceof Error ? e.message : String(e) }
  }
}

/* ---- the bench's grading rule, reimplemented ---- */

/** Numbers as numbers, text trimmed, the way the bench normalises before comparing. */
const norm = (v: unknown): unknown => {
  if (typeof v === 'number') return v
  if (typeof v === 'string') {
    const s = v.trim()
    const n = Number(s.replace(/,/g, ''))
    return s !== '' && Number.isFinite(n) ? Math.round(n * 100) / 100 : s
  }
  return v
}

const sameValue = (a: unknown, b: unknown): boolean => {
  const x = norm(a)
  const y = norm(b)
  if (typeof x === 'number' && typeof y === 'number') return Math.abs(x - y) <= 0.011 + 1e-4 * Math.abs(y)
  return x === y
}

const grade = (q: Question, rows: unknown[][] | null): boolean => {
  if (!rows || rows.length === 0) return false
  if (q.kind === 'scalar') return rows.length === 1 && rows[0].some((v) => sameValue(v, q.gold))
  const gold = new Set((q.gold as unknown[]).map((x) => norm(x)))
  const columns = rows[0].length
  for (let j = 0; j < columns; j++) {
    const got = new Set(rows.map((r) => norm(r[j])))
    if (got.size === gold.size && [...got].every((v) => gold.has(v))) return true
  }
  return false
}

const byId = new Map(data.questions.map((q) => [q.id, q]))
const normal = (rows: unknown): string => JSON.stringify(rows, (_k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v))

try {
  /* ---- the gold answers ---- */
  let golds = 0
  for (const q of data.questions) {
    const got = run(q.goldSql)
    if (got.error) {
      fail(`${q.id}: the gold query does not run against the committed database`, `${got.error}\n      ${q.goldSql}`)
      continue
    }
    if (!grade(q, got.rows)) {
      fail(
        `${q.id}: the gold query's own result does not grade as its gold answer`,
        `gold ${JSON.stringify(q.gold).slice(0, 140)}\n      database ${normal(got.rows).slice(0, 140)}\n      ${q.goldSql}`,
      )
    } else golds++
  }
  if (golds === data.questions.length) console.log(`  ok      all ${golds} gold answers are what the committed database gives, graded by the bench's own rule`)

  /* ---- every recorded run ---- */
  let checked = 0
  let errorsAgreed = 0
  let regraded = 0
  for (const r of data.runs) {
    if (!r.sql) continue
    checked++
    const got = run(r.sql)

    if (r.error) {
      if (!got.error) fail(`${r.question} ${r.condition} seed ${r.seed}: the recording errored and this database answers`, `recorded error ${JSON.stringify(r.error)}\n      ${r.sql}`)
      else errorsAgreed++
      continue
    }
    if (got.error) {
      fail(`${r.question} ${r.condition} seed ${r.seed}: the recording answered and this database errors`, `${got.error}\n      ${r.sql}`)
      continue
    }

    const capped = (got.rows ?? []).slice(0, RECORDED_ROWS)
    if (normal(capped) !== normal(r.rows)) {
      fail(
        `${r.question} ${r.condition} seed ${r.seed}: the rows differ from the recording`,
        `recorded ${normal(r.rows).slice(0, 160)}\n      database ${normal(capped).slice(0, 160)}\n      ${r.sql.replace(/\s+/g, ' ').slice(0, 160)}`,
      )
      continue
    }

    /* The judgement, recomputed from the full result rather than taken. */
    const q = byId.get(r.question)
    if (!q) {
      fail(`${r.question}: a run names a question that is not in the committed set`)
      continue
    }
    const mine = grade(q, got.rows)
    if (mine !== r.correct) {
      fail(
        `${r.question} ${r.condition} seed ${r.seed}: the recording grades this ${r.correct} and the bench's rule gives ${mine}`,
        `gold ${JSON.stringify(q.gold).slice(0, 120)}\n      database ${normal(got.rows).slice(0, 120)}\n      ${r.sql.replace(/\s+/g, ' ').slice(0, 160)}`,
      )
      continue
    }
    regraded++
  }

  if (failed === 0) {
    console.log(`  ok      ${checked} recorded queries replayed, every row the same to the ${RECORDED_ROWS} the bench kept, including ${errorsAgreed} that error in both`)
    console.log(`  ok      ${regraded} recorded verdicts recomputed from the database with the bench's own rule, every one the same`)
  }
} finally {
  db.close()
}

if (failed > 0) {
  console.error('\nA percentage on this page is a count of these verdicts, so a verdict nobody recomputed is a percentage nobody checked.')
  process.exit(1)
}

console.log("replay: every recorded answer and every verdict is what the committed database gives")
