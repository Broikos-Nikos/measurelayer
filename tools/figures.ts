/**
 * Every figure this repository states, computed from the committed runs.
 *
 *   npm run figures
 *
 * Nothing here is typed in. `check:claims` holds the README, the page head and
 * the About box to what this returns, and `check:page` holds the rendered page.
 *
 * The figures are the sampled runs (temperature 0.7, seeds 1 to 3) unless a
 * name says greedy. The sampled set is the one reported, because three samples
 * per question show a variance that a single greedy run hides.
 */

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export type Condition = 'schema' | 'glossary' | 'ontology'

export interface Run {
  question: string
  condition: Condition
  seed: number
  greedy: boolean
  temp: number
  sql: string
  rows: unknown[][] | null
  error: string | null
  correct: boolean
}

export interface Question {
  id: string
  question: string
  kind: string
  goldSql: string
  gold: unknown
}

export interface Data {
  why: string
  recorded: string
  model: string
  source: { bench: string; files: Record<string, string> }
  shop: Record<string, number>
  glossary: string
  ontology: string
  questions: Question[]
  runs: Run[]
}

export const data: Data = JSON.parse(readFileSync(resolve(root, 'src/generated/runs.json'), 'utf8'))

/**
 * The strict regrade, as `check:strict` last computed it.
 *
 * Read from the generated file rather than recomputed, because recomputing it
 * means building five databases and replaying 480 queries against each, which
 * neither the claims gate nor the page can do. `check:strict` refuses a file
 * that disagrees with what it computes, so this is a cache with a gate on it
 * rather than a number somebody typed.
 */
export interface Strict {
  copies: { n: number; seed: number; hash: string }[]
  conditions: Record<Condition, { right: number; strict: number; lost: number }>
  rightRuns: number
  strictRuns: number
  untested: string[]
}
export const strict: Strict = JSON.parse(readFileSync(resolve(root, 'src/generated/strict.json'), 'utf8'))

export const CONDITIONS: readonly Condition[] = ['schema', 'glossary', 'ontology']

const sampled = data.runs.filter((r) => !r.greedy)
const greedy = data.runs.filter((r) => r.greedy)

const of = (c: Condition, rs: Run[] = sampled) => rs.filter((r) => r.condition === c)

/** Right in two trials of three, which is how the bench reports per question. */
const majority = (c: Condition): Set<string> => {
  const out = new Set<string>()
  for (const q of data.questions) {
    const rs = of(c).filter((r) => r.question === q.id)
    if (rs.filter((r) => r.correct).length * 2 > rs.length) out.add(q.id)
  }
  return out
}

const MAJORITY: Record<Condition, Set<string>> = {
  schema: majority('schema'),
  glossary: majority('glossary'),
  ontology: majority('ontology'),
}

/**
 * The exact McNemar test on a pair of conditions, by question majority.
 *
 * Only the discordant pairs carry information: the questions one condition gets
 * and the other does not. The p value is the two sided binomial probability of
 * a split at least this lopsided under the null that each discordant question
 * is a coin flip.
 */
const mcnemar = (a: Condition, b: Condition) => {
  const onlyA = [...MAJORITY[a]].filter((q) => !MAJORITY[b].has(q))
  const onlyB = [...MAJORITY[b]].filter((q) => !MAJORITY[a].has(q))
  const n = onlyA.length + onlyB.length
  const k = Math.min(onlyA.length, onlyB.length)
  /* Two sided exact binomial, summed from both tails of a fair coin. */
  const choose = (m: number, i: number): number => {
    let r = 1
    for (let j = 0; j < i; j++) r = (r * (m - j)) / (j + 1)
    return r
  }
  let p = 0
  for (let i = 0; i <= k; i++) p += choose(n, i)
  p = n === 0 ? 1 : Math.min(1, (2 * p) / 2 ** n)
  return { onlyA: onlyA.length, onlyB: onlyB.length, p: Math.round(p * 10_000) / 10_000 }
}

const count = (c: Condition) => {
  const rs = of(c)
  return {
    runs: rs.length,
    correct: rs.filter((r) => r.correct).length,
    errors: rs.filter((r) => r.error).length,
    majority: MAJORITY[c].size,
    greedy: of(c, greedy).filter((r) => r.correct).length,
  }
}

/** Questions where the two definition texts disagree, by majority. */
const textsDisagree = (): string[] =>
  data.questions
    .filter((q) => MAJORITY.glossary.has(q.id) !== MAJORITY.ontology.has(q.id))
    .map((q) => q.id)

/** Questions the schema alone got and a definition text lost. */
const definitionsLost = (c: Condition): string[] =>
  data.questions.filter((q) => MAJORITY.schema.has(q.id) && !MAJORITY[c].has(q.id)).map((q) => q.id)

const percent = (n: number, of: number) => Math.round((100 * n) / of)

/** The shop the queries ran against, counted from the committed database. */
const shopCounts = (): number[] => {
  const db = new DatabaseSync(resolve(root, 'public/data/shop.db'), { readOnly: true })
  const out = ['customers', 'orders', 'invoices', 'refunds'].map((t) => (db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get() as { c: number }).c)
  db.close()
  return out
}

export const figures = {
  model: data.model,
  recorded: data.recorded,
  questions: data.questions.length,
  trials: Math.max(...data.questions.map((q) => of('schema').filter((r) => r.question === q.id).length)),
  temperature: [...new Set(sampled.map((r) => r.temp))][0] ?? 0,
  /** Characters, because the claim is that a small text was enough. */
  glossaryChars: data.glossary.length,
  ontologyChars: data.ontology.length,
  schema: count('schema'),
  glossary: count('glossary'),
  ontology: count('ontology'),
  percent: {
    schema: percent(count('schema').correct, count('schema').runs),
    glossary: percent(count('glossary').correct, count('glossary').runs),
    ontology: percent(count('ontology').correct, count('ontology').runs),
  },
  /** The three paired tests the bench reports. */
  tests: {
    glossaryOverSchema: mcnemar('glossary', 'schema'),
    ontologyOverSchema: mcnemar('ontology', 'schema'),
    ontologyOverGlossary: mcnemar('ontology', 'glossary'),
  },
  textsDisagree: textsDisagree(),
  /**
   * The smallest difference between the two texts this test could have called
   * significant, computed rather than guessed.
   *
   * Only the discordant questions carry information, and there are 9 of them.
   * The smallest split of 9 that reaches p below 0.05 on a two sided exact
   * binomial is 8 to 1, which is 7 questions of 40, so 17.5 points. The README
   * and the page said "about 15 points" before the audit, which was typed, was
   * whitelisted in the claims gate as something it is not, and was too small.
   */
  smallestDetectable: (() => {
    const d = textsDisagree().length
    const choose = (n: number, k: number): number => {
      let r = 1
      for (let j = 0; j < k; j++) r = (r * (n - j)) / (j + 1)
      return r
    }
    const p = (n: number, k: number): number => {
      let sum = 0
      for (let i = 0; i <= k; i++) sum += choose(n, i)
      return Math.min(1, (2 * sum) / 2 ** n)
    }
    let smallest = -1
    for (let k = 0; k <= Math.floor(d / 2); k++) if (p(d, k) < 0.05) smallest = k
    const questions = data.questions.length
    return {
      discordant: d,
      split: smallest >= 0 ? `${d - smallest} to ${smallest}` : 'none',
      points: smallest >= 0 ? Math.round((1000 * (d - 2 * smallest)) / questions) / 10 : null,
    }
  })(),
  /**
   * Runs whose query reads the clock, and the ones among them graded right.
   *
   * Computed, because the README used to claim the page named these and the
   * page named none of them: 13 queries read the clock and 4 of those are right
   * only because the run happened in December. A reader is owed both numbers
   * and the questions they fall on.
   */
  clock: (() => {
    const reads = data.runs.filter((r) => /'now'/i.test(r.sql ?? ''))
    const right = reads.filter((r) => r.correct)
    return {
      runs: reads.length,
      right: right.length,
      questions: [...new Set(reads.map((r) => r.question))].sort(),
      rightOn: [...new Set(right.map((r) => r.question))].sort(),
    }
  })(),
  /**
   * Right verdicts that come from a query asking the wrong thing.
   *
   * These two were found by reading, not by a rule, so they are named here
   * rather than derived. What is checked is that they are what this file says
   * they are: each must be recorded right in a majority of its trials, or the
   * README is describing runs that do not exist.
   */
  rightForTheWrongReason: (() => {
    const named = ['Q19', 'Q16'] as const
    for (const id of named) {
      const rs = sampled.filter((r) => r.question === id && r.condition === 'schema')
      if (rs.length === 0) throw new Error(`${id} is named as right for the wrong reason and has no schema runs`)
      if (rs.filter((r) => r.correct).length * 2 <= rs.length) {
        throw new Error(`${id} is named as right for the wrong reason and is not recorded right in a majority of its schema trials`)
      }
    }
    return [...named]
  })(),
  definitionsLost: {
    glossary: definitionsLost('glossary'),
    ontology: definitionsLost('ontology'),
  },
  /**
   * The question the page opens on, with the answer each condition gave.
   *
   * The README's alt text names two amounts, what the schema alone returned and
   * what the shop's own books say. They are figures like any other, so they are
   * taken from the runs rather than typed: check:claims refuses a number the
   * runs do not produce, and it found these two typed on its first run.
   */
  hero: (() => {
    const id = 'Q01'
    const q = data.questions.find((x) => x.id === id)
    if (!q) throw new Error(`the page opens on ${id} and the committed runs do not have it`)
    const schema = sampled.find((r) => r.question === id && r.condition === 'schema')
    return {
      id,
      question: q.question,
      gold: q.gold,
      schemaAnswer: schema?.rows?.[0]?.[0] ?? null,
      schemaCorrect: !!schema?.correct,
    }
  })(),
  shop: shopCounts(),
  shopInRuns: ['customers', 'orders', 'invoices', 'refunds'].map((t) => data.shop[t] ?? -1),
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const f = figures
  console.log(`model ${f.model}, recorded ${f.recorded}, ${f.questions} questions, ${f.trials} sampled trials each`)
  for (const c of CONDITIONS) {
    const t = f[c]
    console.log(`  ${c.padEnd(9)} ${t.correct} of ${t.runs} right (${f.percent[c]}%), ${t.majority} of ${f.questions} by majority, ${t.errors} SQL errors, greedy ${t.greedy} of ${f.questions}`)
  }
  console.log(`  glossary ${f.glossaryChars.toLocaleString()} characters, ontology ${f.ontologyChars.toLocaleString()}`)
  for (const [name, t] of Object.entries(f.tests)) {
    console.log(`  ${name.padEnd(22)} ${t.onlyA} to ${t.onlyB}, p ${t.p}`)
  }
  console.log(`  the two texts disagree on ${f.textsDisagree.length} questions: ${f.textsDisagree.join(' ')}`)
  console.log(`  definitions lost what the schema had: glossary ${f.definitionsLost.glossary.join(' ') || 'none'}, ontology ${f.definitionsLost.ontology.join(' ') || 'none'}`)
}
