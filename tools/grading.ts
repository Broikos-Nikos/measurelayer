/**
 * The bench's grading rule, in one place.
 *
 * `check:replay` reimplemented this rule from `m25b.py` so that "right" on the
 * page means "equals what the committed database says" rather than "equals a
 * flag somebody wrote". Part two needs the same rule a second time, to regrade
 * every right run against perturbed copies of the shop, and a second copy of a
 * rule is a rule that drifts: the two would agree on the day they were written
 * and disagree the first time one of them was corrected.
 *
 * So the rule lives here and both gates import it. Nothing here reads a file,
 * opens a database or decides anything about the project: it is the comparison
 * and the clock, and nothing else.
 *
 * The rule, unchanged from `check:replay`'s own header:
 *
 *   - a scalar question is right when the query returned exactly one row and
 *     any cell in it matches the gold within `0.011 + 1e-4 * |gold|`, which is
 *     a cent plus a part in ten thousand;
 *   - a list question is right when the set of values in any one column equals
 *     the gold set. Order does not matter and neither does which column it is.
 *
 * The three departures from the Python are stated in `check:replay`'s header
 * and are properties of this file: text is compared case sensitively, a parsed
 * numeric string is rounded to the cent, and the whole result set is read where
 * the bench's grader stopped at 200 rows.
 */

import { DatabaseSync } from 'node:sqlite'
import type { Question } from './figures.ts'

/** The bench stored the first 20 rows of every result. */
export const RECORDED_ROWS = 20

/**
 * The instant every replayed query reads as "now".
 *
 * 13 of the 480 recorded queries ask the clock. Pinned to the day the runs were
 * recorded, any time on 2026-12-21 reproduces every recorded row. Unpinned,
 * this gate answers differently every day and the audit found the first
 * divergence on 2026-12-25.
 */
export const PINNED_NOW = '2026-12-21 12:00:00'

/** The same query with its clock pinned. Nothing else is rewritten. */
export const pinClock = (sql: string): string => sql.replace(/'now'/gi, `'${PINNED_NOW}'`)

/**
 * A clock the pin above does not reach: `CURRENT_TIMESTAMP`, a double quoted
 * `"now"`, `date()` with no time value, `strftime('%Y-%m')` with a format and
 * nothing to format. No run recorded in part one uses any of them, which is
 * why the pattern exists: part two records new model-written SQL and a model
 * writes whichever spelling it likes.
 */
export const RESIDUAL_CLOCK =
  /\bCURRENT_(?:DATE|TIME|TIMESTAMP)\b|"now"|\b(?:date|datetime|time|julianday|unixepoch)\s*\(\s*\)|\bstrftime\s*\(\s*'[^']*'\s*\)/i

/** Numbers as numbers, text trimmed, the way the bench normalises before comparing. */
export const norm = (v: unknown): unknown => {
  if (typeof v === 'number') return v
  if (typeof v === 'string') {
    const s = v.trim()
    const n = Number(s.replace(/,/g, ''))
    return s !== '' && Number.isFinite(n) ? Math.round(n * 100) / 100 : s
  }
  return v
}

export const sameValue = (a: unknown, b: unknown): boolean => {
  const x = norm(a)
  const y = norm(b)
  if (typeof x === 'number' && typeof y === 'number') return Math.abs(x - y) <= 0.011 + 1e-4 * Math.abs(y)
  return x === y
}

/**
 * Right or wrong, against a gold value given here rather than read from the
 * question. The gold is a parameter because part two recomputes it on each
 * perturbed copy of the shop: the question's own `gold` field is the answer on
 * the committed database and means nothing on a copy where the amounts have
 * been rescaled.
 */
export const gradeAgainst = (kind: Question['kind'], gold: unknown, rows: unknown[][] | null): boolean => {
  if (!rows || rows.length === 0) return false
  if (kind === 'scalar') return rows.length === 1 && rows[0].some((v) => sameValue(v, gold))
  const want = new Set((gold as unknown[]).map((x) => norm(x)))
  const columns = rows[0].length
  for (let j = 0; j < columns; j++) {
    const got = new Set(rows.map((r) => norm(r[j])))
    if (got.size === want.size && [...got].every((v) => want.has(v))) return true
  }
  return false
}

/** The question's own gold, which is what `check:replay` grades against. */
export const grade = (q: Question, rows: unknown[][] | null): boolean => gradeAgainst(q.kind, q.gold, rows)

export interface Result {
  rows: unknown[][] | null
  error: string | null
}

/** A runner over one database. Every query goes through the clock pin. */
export const runnerFor = (db: DatabaseSync) => (sql: string): Result => {
  try {
    const stmt = db.prepare(pinClock(sql))
    stmt.setReadBigInts(false)
    return { rows: (stmt.all() as Record<string, unknown>[]).map((r) => Object.values(r)), error: null }
  } catch (e) {
    return { rows: null, error: e instanceof Error ? e.message : String(e) }
  }
}
