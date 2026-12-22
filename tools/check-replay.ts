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
 * Three small departures from the Python, found by the audit, none of which
 * changes a verdict on these runs and all of which are stated rather than left
 * for a reader to find: this compares text case sensitively where the bench
 * normalises less strictly, it rounds a parsed numeric string to the cent, and
 * it reads the whole result set where the bench's own grader stopped at 200
 * rows. If a future run turns on any of the three, this is the paragraph to
 * come back to.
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

/**
 * The instant every replayed query reads as "now".
 *
 * 13 of the 480 recorded queries ask the clock: `date('now', '-30 days')`,
 * `strftime('%Y-%m', 'now')` and the like. Replaying those against the live
 * clock means this gate answers differently every day, and the audit simulated
 * forward and found the first divergence on 2026-12-25 and nine runs differing
 * from 2027-01-01. Because `npm run build` runs `npm run check`, that is not a
 * stale gate: it is every deploy from the 25th failing.
 *
 * So the clock is pinned to the day the runs were recorded. Any time on
 * 2026-12-21 reproduces every recorded row, verified against all 13.
 *
 * This is also a finding about the runs themselves, not only about the gate.
 * Four of those 13 were graded right, and they are right because the run
 * happened in December: Q19 schema seeds 1 and 3, and Q35 ontology seed 1 and
 * its greedy run. The page and the README say so.
 */
const PINNED_NOW = '2026-12-21 12:00:00'

/** The same query with its clock pinned. Nothing else is rewritten. */
const pinClock = (sql: string): string => sql.replace(/'now'/gi, `'${PINNED_NOW}'`)

/**
 * A clock the pin above does not reach.
 *
 * `pinClock` rewrites `'now'` and nothing else, so `CURRENT_TIMESTAMP`, a
 * double quoted `"now"`, or `date()` with no time value all still read the
 * machine's clock and bring back the failure the pin exists to prevent. No run
 * recorded so far uses those spellings, which is exactly why this is here: part
 * two records new model-written SQL, and a model writes whichever spelling it
 * likes. Respelling one query with `CURRENT_TIMESTAMP` passed this gate today
 * and would have failed it from the 25th.
 */
const RESIDUAL_CLOCK =
  /\bCURRENT_(?:DATE|TIME|TIMESTAMP)\b|"now"|\b(?:date|datetime|time|julianday|unixepoch)\s*\(\s*\)|\bstrftime\s*\(\s*'[^']*'\s*\)/i

/*
 * The limit of the rule above, stated rather than left for the next reader.
 *
 * It reads the query as text, so a clock assembled at run time defeats it:
 * `'no' || 'w'` concatenates to `now` and nothing here can see that. The audit
 * raised it and called it contrived, and it is, but a gate's header is where a
 * known gap belongs. Every spelling a model has actually written is covered,
 * and `strftime('%Y-%m')` with no time value was added after the audit found
 * node:sqlite answering it with the current month.
 */

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

/* Three conditions, three sampled seeds and one greedy run per question. */
const CONDITION_COUNT = 3
const SEEDS_PER_CONDITION = 4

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
  /*
   * ---- the set of runs itself ----
   *
   * Every percentage is a count over these runs, so a run that is missing moves
   * one. The audit deleted a run and this gate passed; only check:claims caught
   * it, and only because the README's totals no longer matched. Here the shape
   * is asserted directly: one run per question, condition, seed and temperature,
   * with nothing missing and nothing counted twice.
   */
  const keys = new Set(data.runs.map((r) => `${r.question}|${r.condition}|${r.seed}|${r.temp}`))
  const expected = data.questions.length * CONDITION_COUNT * SEEDS_PER_CONDITION
  if (keys.size !== data.runs.length) {
    fail(`${data.runs.length} runs carry only ${keys.size} distinct question, condition, seed and temperature keys`, 'Two runs with one key means one of them is a duplicate and a count over them is wrong.')
  }
  if (data.runs.length !== expected) {
    fail(
      `${data.runs.length} runs where ${data.questions.length} questions over ${CONDITION_COUNT} conditions and ${SEEDS_PER_CONDITION} trials give ${expected}`,
      'A run missing from this file moves a percentage, and nothing else in the repository would notice.',
    )
  }
  if (failed === 0) console.log(`  ok      ${data.runs.length} runs, one for each of ${data.questions.length} questions by ${CONDITION_COUNT} conditions by ${SEEDS_PER_CONDITION} trials, none missing and none twice`)

  /* ---- the gold answers ---- */
  let golds = 0
  for (const q of data.questions) {
    const got = run(pinClock(q.goldSql))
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
  let noQuery = 0
  for (const r of data.runs) {
    /*
     * A run that produced no answer cannot be right, and this is asserted
     * before anything is skipped. The first version put the errored-run check
     * after `if (!r.sql) continue`, so a run with an empty query and a verdict
     * of right was never examined at all: the audit forged one, moved the
     * README, the head and the About box to match, and both gates passed.
     */
    if (!r.sql || r.error) {
      if (r.correct) {
        fail(
          `${r.question} ${r.condition} seed ${r.seed}: the run produced no answer and the recording grades it right`,
          r.sql ? `error ${JSON.stringify(r.error)}` : 'there is no query on this run at all',
        )
      }
    }
    if (!r.sql) {
      noQuery++
      continue
    }
    checked++

    const pinned = pinClock(r.sql)
    const residual = pinned.match(RESIDUAL_CLOCK)
    if (residual) {
      fail(
        `${r.question} ${r.condition} seed ${r.seed}: the query reads a clock the pin does not rewrite, ${JSON.stringify(residual[0])}`,
        `Only 'now' is pinned. This query answers differently on a different day, which is the failure PINNED_NOW exists to prevent.\n      ${r.sql.replace(/\s+/g, ' ').slice(0, 160)}`,
      )
      continue
    }

    const got = run(pinned)

    if (r.error) {
      if (!got.error) fail(`${r.question} ${r.condition} seed ${r.seed}: the recording errored and this database answers`, `recorded error ${JSON.stringify(r.error)}\n      ${r.sql}`)
      else errorsAgreed++
      /*
       * A query that did not run cannot have returned the right answer, and
       * until the audit this gate skipped these entirely: flipping an errored
       * run's verdict to right passed both this and check:claims, because the
       * percentages moved together with the README. The verdict is checked here
       * whether the query ran or not.
       */
      if (r.correct) {
        fail(
          `${r.question} ${r.condition} seed ${r.seed}: the query errored and the recording grades it right`,
          `error ${JSON.stringify(r.error)}\n      A query that did not run returned no answer at all.`,
        )
      }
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
    if (noQuery > 0) console.log(`  ok      ${noQuery} runs carry no query, every one of them graded wrong`)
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
