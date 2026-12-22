/**
 * Turn the M25b bench's raw runs into the data this page replays.
 *
 *   M25B_BENCH=<path> npm run build:runs
 *
 * The bench lives outside this repository, in the owner's knowledge base at
 * `skills/ai-knowledge/_bench/m25b-glossary-ontology/`. It is read only here
 * and it is not committed: it carries a 461 KB model server log and a 244 KB
 * run file. What this writes is the slice the page needs, plus the sha256 of
 * every source file it read, so the committed data traces back to the run that
 * produced it.
 *
 * The bench directory is required from the environment rather than defaulted,
 * because a path on the machine that wrote a file is a leak and a build that
 * works nowhere else. Nobody without the bench can rebuild these runs, and
 * everybody has the committed result.
 *
 * ## What is kept
 *
 * Per run: the question, the condition, the seed, the SQL the model wrote, the
 * rows the database gave back, whether that matched the gold answer, and any
 * SQL error. Per question: the English, the gold SQL and the gold answer, so a
 * reader can see what the right query was and not only that a query was wrong.
 *
 * Both texts are committed whole, the 2.4 KB markdown glossary and the Turtle
 * ontology, because the finding is that they are indistinguishable and a reader
 * cannot check that without both in front of them.
 *
 * Dropped: the system prompt around them, the token counts and the wall clock.
 */

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BENCH = process.env.M25B_BENCH

const need = (name: string): string => {
  if (!BENCH) {
    console.error('FAIL  M25B_BENCH is not set')
    console.error('      Set it to the m25b-glossary-ontology directory of the bench that recorded these runs. The')
    console.error('      committed src/generated/runs.json is what the page and every gate read, so nothing here')
    console.error('      needs the bench unless the runs are being rebuilt.')
    process.exit(1)
  }
  const path = resolve(BENCH, name)
  if (!existsSync(path)) {
    console.error(`FAIL  ${path} is missing`)
    process.exit(1)
  }
  return path
}

const sha = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex')

const jsonl = (path: string): any[] =>
  readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))

const runsPath = need('runs.jsonl')
const questionsPath = need('questions.jsonl')
const glossaryPath = need('_glossary.md')
const ontologyPath = need('ontology.ttl')

const questions = jsonl(questionsPath)
const runs = jsonl(runsPath)

/** The shop the queries ran against, committed here and counted rather than described. */
const shopCounts = (): Record<string, number> => {
  const db = new DatabaseSync(resolve(root, 'public/data/shop.db'), { readOnly: true })
  const out: Record<string, number> = {}
  for (const t of ['customers', 'orders', 'invoices', 'refunds']) {
    out[t] = (db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get() as { c: number }).c
  }
  db.close()
  return out
}

const data = {
  why: 'Every figure on the page and in the README is computed from these runs by tools/figures.ts. Nothing is typed in by hand.',
  recorded: '2026-12-21',
  model: 'Qwen3-4B-Instruct-2507 Q4_K_M',
  source: {
    bench: 'skills/ai-knowledge/_bench/m25b-glossary-ontology',
    files: {
      'runs.jsonl': sha(runsPath),
      'questions.jsonl': sha(questionsPath),
      '_glossary.md': sha(glossaryPath),
      'ontology.ttl': sha(ontologyPath),
    },
  },
  shop: shopCounts(),
  /* Both texts whole. The finding is that they are indistinguishable, and a
     reader cannot check that without reading them. */
  glossary: readFileSync(glossaryPath, 'utf8').replace(/\r\n/g, '\n'),
  ontology: readFileSync(ontologyPath, 'utf8').replace(/\r\n/g, '\n'),
  questions: questions.map((q) => ({
    id: q.id,
    question: q.question,
    kind: q.kind,
    goldSql: q.gold_sql,
    gold: q.gold,
  })),
  runs: runs.map((r) => ({
    question: r.q,
    condition: r.cond as 'schema' | 'glossary' | 'ontology',
    seed: r.seed,
    greedy: r.temp === 0,
    temp: r.temp,
    sql: r.sql ?? '',
    rows: r.rows ?? null,
    error: r.error ?? null,
    correct: !!r.correct,
  })),
}

mkdirSync(resolve(root, 'src/generated'), { recursive: true })
const out = resolve(root, 'src/generated/runs.json')
writeFileSync(out, JSON.stringify(data) + '\n')

const sampled = data.runs.filter((r) => !r.greedy)
console.log(`  ok      ${data.runs.length} runs over ${questions.length} questions, ${sampled.length} sampled and ${data.runs.length - sampled.length} greedy`)
console.log(`  ok      the glossary is ${data.glossary.length.toLocaleString()} characters and the ontology ${data.ontology.length.toLocaleString()}`)
console.log(`  ok      src/generated/runs.json, ${readFileSync(out).length.toLocaleString()} bytes, from runs.jsonl ${data.source.files['runs.jsonl'].slice(0, 16)}`)
