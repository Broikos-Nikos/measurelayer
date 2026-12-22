/**
 * The page: one recorded question, three conditions, side by side.
 *
 * Nothing here runs a model and nothing here runs SQL. Every run was recorded
 * by the M25b bench on 2026-12-21 and is committed in `src/generated/runs.json`,
 * and `npm run check:replay` proves each of those queries still gives the same
 * rows against the committed database. Every number on screen is computed from
 * that file at load, by the same code the gates run.
 */

import './style.css'
import runsData from './generated/runs.json'

type Condition = 'schema' | 'glossary' | 'ontology'

interface Run {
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

interface Question {
  id: string
  question: string
  kind: string
  goldSql: string
  gold: unknown
}

const data = runsData as unknown as {
  recorded: string
  model: string
  shop: Record<string, number>
  glossary: string
  ontology: string
  questions: Question[]
  runs: Run[]
}

const el = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!

const CONDITIONS: Condition[] = ['schema', 'glossary', 'ontology']

const NAME: Record<Condition, string> = {
  schema: 'the schema alone',
  glossary: 'the markdown glossary',
  ontology: 'the ontology',
}

const sampled = data.runs.filter((r) => !r.greedy)
const of = (c: Condition) => sampled.filter((r) => r.condition === c)

/* Everything the prose states, computed rather than remembered. */
const TRIALS = Math.max(...data.questions.map((q) => of('schema').filter((r) => r.question === q.id).length))
const TEMPERATURE = [...new Set(sampled.map((r) => r.temp))][0] ?? 0
const TOTALS = Object.fromEntries(
  CONDITIONS.map((c) => [
    c,
    { runs: of(c).length, correct: of(c).filter((r) => r.correct).length, errors: of(c).filter((r) => r.error).length },
  ]),
) as Record<Condition, { runs: number; correct: number; errors: number }>
const PERCENT = Object.fromEntries(CONDITIONS.map((c) => [c, Math.round((100 * TOTALS[c].correct) / TOTALS[c].runs)])) as Record<Condition, number>

/** Right in two trials of three, which is how a question is scored. */
const majority = (c: Condition, id: string): boolean => {
  const rs = of(c).filter((r) => r.question === id)
  return rs.filter((r) => r.correct).length * 2 > rs.length
}

const DISAGREE = data.questions.filter((q) => majority('glossary', q.id) !== majority('ontology', q.id)).map((q) => q.id)

/**
 * The smallest difference between the two texts this test could have called
 * significant, computed here the way tools/figures.ts computes it.
 *
 * The page said "about 15 points" until the audit, which was typed, was wrong,
 * and was too small: only the discordant questions carry information, and the
 * smallest split of them that reaches p below 0.05 is the figure below.
 */
const SMALLEST = (() => {
  const d = DISAGREE.length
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
  return {
    split: smallest >= 0 ? `${d - smallest} to ${smallest}` : 'none',
    points: smallest >= 0 ? Math.round((1000 * (d - 2 * smallest)) / data.questions.length) / 10 : 0,
  }
})()

/**
 * The queries that read the clock, and the ones among them graded right.
 *
 * Computed here the way tools/figures.ts computes it. The README claimed this
 * page named them when it named none of them, which the audit caught.
 */
const CLOCK = (() => {
  const reads = data.runs.filter((r) => /'now'/i.test(r.sql ?? ''))
  const right = reads.filter((r) => r.correct)
  return {
    runs: reads.length,
    right: right.length,
    questions: [...new Set(reads.map((r) => r.question))].sort(),
    rightOn: [...new Set(right.map((r) => r.question))].sort(),
  }
})()

/** Questions where a right verdict comes from a query that asks the wrong thing. */
const RIGHT_WRONG = ['Q19', 'Q16']

const text = (tag: string, className: string, body: string): HTMLElement => {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.textContent = body
  return node
}

/** An answer as a reader can compare it with the gold. */
const answerOf = (r: Run): string => {
  if (r.error) return `SQL error: ${r.error}`
  if (!r.rows || r.rows.length === 0) return 'no rows'
  if (r.rows.length === 1 && r.rows[0].length === 1) return String(r.rows[0][0])
  if (r.rows[0].length === 1) return r.rows.map((x) => String(x[0])).join(', ')
  return r.rows.map((x) => x.join(' | ')).join('; ')
}

const goldOf = (q: Question): string => (Array.isArray(q.gold) ? (q.gold as unknown[]).join(', ') : String(q.gold))

const drawArms = (id: string): void => {
  const q = data.questions.find((x) => x.id === id)!
  el('[data-ask]').textContent = q.question

  const arms = el('[data-arms]')
  arms.replaceChildren()

  for (const condition of CONDITIONS) {
    const column = document.createElement('div')
    column.className = `arm arm--${condition}`
    column.append(text('h3', 'arm__name', NAME[condition]))

    const runs = of(condition)
      .filter((r) => r.question === id)
      .sort((a, b) => a.seed - b.seed)

    for (const r of runs) {
      const card = document.createElement('div')
      card.className = 'run'
      card.append(text('p', 'run__seed', `run ${r.seed} of ${runs.length}`))
      card.append(text('pre', 'sql mono', r.sql ? r.sql.replace(/\s+/g, ' ').trim() : 'no query'))

      const answer = document.createElement('div')
      answer.className = r.correct ? 'changed changed--none' : 'changed changed--some'
      answer.append(text('p', 'changed__head', r.correct ? 'the answer the shop gives' : 'not the answer the shop gives'))
      answer.append(text('p', 'answer mono', answerOf(r)))
      card.append(answer)

      card.append(text('p', r.correct ? 'verdict verdict--ok' : 'verdict verdict--harm', r.correct ? 'right' : 'wrong'))
      column.append(card)
    }
    arms.append(column)
  }

  el('[data-caption]').textContent =
    `The shop's own answer: ${goldOf(q)}. ${TRIALS} runs of each condition at temperature ${TEMPERATURE}, recorded ${data.recorded} on ${data.model}. ` +
    `Every query above was run again against the committed database by npm run check:replay, and every row and every verdict came back the same. ` +
    `The gold query is in the repository, so a reader can disagree with it.`
}

const drawPicker = (): void => {
  const select = el<HTMLSelectElement>('#question')
  for (const q of data.questions) {
    const option = document.createElement('option')
    option.value = q.id
    option.textContent = q.question.length > 70 ? q.question.slice(0, 69) + '…' : q.question
    select.append(option)
  }
  /* Opens on the question the whole page is about: the schema alone counted
     cancelled orders as sales, and both definition texts did not. */
  select.value = 'Q01'
  select.addEventListener('change', () => drawArms(select.value))
}

const drawTotals = (): void => {
  const table = document.createElement('table')
  table.innerHTML =
    `<caption>Sampled runs, ${TRIALS} per question per condition</caption>` +
    '<thead><tr><th scope="col">what the model was given</th><th scope="col">runs</th><th scope="col">right</th>' +
    '<th scope="col">right, percent</th><th scope="col">SQL errors</th></tr></thead>'
  const body = document.createElement('tbody')
  for (const c of CONDITIONS) {
    const tr = document.createElement('tr')
    tr.innerHTML = `<th scope="row">${NAME[c]}</th><td>${TOTALS[c].runs}</td><td>${TOTALS[c].correct}</td><td>${PERCENT[c]}</td><td>${TOTALS[c].errors}</td>`
    body.append(tr)
  }
  table.append(body)
  el('[data-totals]').replaceChildren(table)

  el('[data-totals-caption]').textContent =
    `Both texts are far above the schema alone and neither is above the other: by question majority they ` +
    `disagree on ${DISAGREE.length} of ${data.questions.length} questions, in both directions, with no pattern by term. ` +
    `Only those ${DISAGREE.length} carry information, and the smallest split of them this test could have called significant is ` +
    `${SMALLEST.split}, which is ${SMALLEST.points} points of ${data.questions.length}. So they are indistinguishable here, not equivalent: a real gap ` +
    `smaller than that could not have shown. And a verdict is the value this database gives rather than a query that asks the right ` +
    `question: on ${RIGHT_WRONG.join(' and ')} a query that asks for the wrong thing is graded right because the two numbers coincide here.`
}

const drawTexts = (): void => {
  el('[data-texts-caption]').textContent =
    `The glossary is ${data.glossary.length.toLocaleString()} characters of markdown and the ontology ${data.ontology.length.toLocaleString()} of Turtle, carrying the same definitions. ` +
    'Both are here because the finding is that they are indistinguishable, and a reader cannot check that without reading them.'

  const host = el('[data-texts]')
  host.replaceChildren()
  for (const [name, body] of [
    ['the markdown glossary', data.glossary],
    ['the ontology', data.ontology],
  ] as const) {
    const card = document.createElement('div')
    card.className = 'textcard'
    card.append(text('h3', 'arm__name', name))
    card.append(text('pre', 'mono', body.trim()))
    host.append(card)
  }
}

const drawLimits = (): void => {
  el('[data-limits]').replaceChildren(
    ...[
      `One model, ${data.model}, on one synthetic shop of ${data.shop.customers} customers and ${data.shop.orders} orders. No real person and no real money.`,
      `${data.questions.length} questions written by the same hand as both texts and as the gold answers. A large difference shows; a small one does not.`,
      'In all three conditions the model wrote the SQL. These texts changed what it knew, not who computed the figure, so none of this is evidence that a business figure has stopped being a guess.',
      'There is no measure layer in this repository yet. The part of this project where the model picks a defined measure and code assembles the query has no recorded run, so nothing here is a measurement of it.',
      'A verdict here is the value this database gives, not a query that asks the right question. On Q19 a query that counts from the start of this month is graded right for a question about last month, and on Q16 one that counts invoices is graded right for a question about customers, because on this shop the numbers coincide. How many runs are like that is not measured here.',
      `${CLOCK.runs} of these queries read the clock, on ${CLOCK.questions.join(', ')}. ${CLOCK.right} of those runs are graded right because the run happened in December: all four ask for this month, and a query counting from the start of the current month lands on the right rows in December 2026 and would not in February 2027. They are on ${CLOCK.rightOn.join(' and ')} and they are counted in the percentages above as the bench recorded them.`,
      `Definitions cost something too: ${data.questions.filter((q) => majority('schema', q.id) && !majority('glossary', q.id)).length} questions the schema alone got right were lost with the glossary, from longer queries that referenced an unjoined table, dropped the SELECT, or added a filter nobody asked for.`,
      'The ontology is Turtle read as text in a prompt. Nothing here reasons over it, validates against it, or serves it to anything, so this is not a measurement of what an ontology is for.',
      'A larger model may use an ontology\u2019s structure in ways a 4B model does not. That is the obvious next test and it is not this one.',
    ].map((s) => text('li', '', s)),
  )
}

const boot = (): void => {
  drawPicker()
  drawTotals()
  drawTexts()
  drawLimits()
  drawArms('Q01')

  el('[data-footer]').textContent =
    `Recorded ${data.recorded}: ${data.runs.length} runs over ${data.questions.length} questions, ${sampled.length} of them sampled at temperature ${TEMPERATURE} and the rest greedy. ` +
    'The page replays them and computes every figure on it from the same file the gates read. No model and no query runs here.'
}

boot()
