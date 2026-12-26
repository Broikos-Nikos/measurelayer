/**
 * Five copies of the shop, each a different shop, each still obeying every rule
 * the glossary and the schema state.
 *
 *   node tools/perturb.ts            writes them under .perturbed/ and prints their hashes
 *
 * ## Why a copy at all
 *
 * `check:replay` answers "does this database still give the recorded rows". It
 * cannot answer "is this query right", because a wrong query can give the right
 * number on one database. The audit of 22 December regraded every right run on
 * perturbed copies and found 28 of 207 sampled right verdicts right by
 * coincidence: a query counting this month where the question asked for last
 * month, marked right because the two counts happened to be equal.
 *
 * So a measure that survives a perturbed shop is the point of part two, and
 * these are the shops it has to survive.
 *
 * ## What may change and what may not
 *
 * The temptation is to keep the copies tidy, and tidy is exactly wrong: every
 * regularity held constant is a coincidence the regrade can no longer catch.
 * The first design of this file held invoice amount equal to order amount, kept
 * refunds on delivered orders only, and kept every refund inside its order's
 * amount. None of those three is in the glossary, and each one hides a class of
 * wrong query: `SUM(invoices.amount_eur)` for gross sales is right on every
 * copy if the amounts always match, and "refunds from fulfilled orders" is
 * right on every copy if refunds only ever sit there. The auditor caught it
 * before the gate was written.
 *
 * **Held on every copy, because the schema or the glossary says so:**
 *
 *   1. `status` is one of the five the schema's CHECK allows;
 *   2. at most one invoice per order, which the schema's UNIQUE says;
 *   3. an order with status paid, shipped or delivered has an invoice with
 *      `paid = 1`, because the glossary says those orders are paid orders;
 *   4. a cancelled order has no paid invoice. The glossary does not say this in
 *      one sentence; it says a cancelled order never counts in sales and it
 *      says gross sales is the sum over paid orders, and a cancelled order with
 *      a paid invoice makes those two sentences contradict each other, which
 *      would leave the gold answer undefined rather than merely perturbed;
 *   5. no order is dated after 2026-12-16, because the glossary pins the end of
 *      the data there and "this month" and "last month" are defined from it;
 *   6. every reference resolves: orders to customers, invoices and refunds to
 *      orders.
 *
 * **Free to move, because nothing states it:**
 *
 *   - an invoice's amount against its order's amount: equal on copies 1, 3 and
 *     5, deliberately different on 2 and 4;
 *   - which statuses carry refunds: delivered only on copies 2 and 4, as the
 *     committed shop has it, and paid and shipped as well on 1, 3 and 5;
 *   - whether a refund exceeds its order: it may on copy 5;
 *   - whether a pending order has an unpaid invoice or none at all.
 *
 * **Held although nothing states it, and said so rather than left to be found:**
 * no copy gives a pending order a paid invoice. The glossary names paid,
 * shipped and delivered as the paid orders and says nothing about pending, so a
 * query that assumes pending means unpaid survives every copy here. Adding a
 * sixth copy that breaks it is the obvious next perturbation.
 *
 * ## Determinism
 *
 * One seed per copy, a mulberry32 generator written here rather than taken from
 * `Math.random`, and a content hash printed for each copy: the same command on
 * any machine produces the same five shops and the same five hashes. The hash
 * is over an ordered dump of the four tables rather than the file's bytes,
 * because SQLite is free to write the same data differently.
 */

import { copyFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const SHOP = resolve(root, 'public/data/shop.db')
export const COPIES_DIR = resolve(root, '.perturbed')

/** The last day the glossary says the data covers. */
export const LAST_DAY = '2026-12-16'

/** One seeded generator, so a copy is a function of its seed and nothing else. */
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export interface Recipe {
  readonly n: number
  readonly seed: number
  /** Invoice amounts follow their order's amount, or move independently. */
  readonly invoicesFollowOrders: boolean
  /** Which order statuses a refund may sit on. */
  readonly refundStatuses: readonly string[]
  /** A refund may be larger than the order it belongs to. */
  readonly refundsMayExceed: boolean
}

export const RECIPES: readonly Recipe[] = [
  { n: 1, seed: 20261226, invoicesFollowOrders: true, refundStatuses: ['delivered', 'paid', 'shipped'], refundsMayExceed: false },
  { n: 2, seed: 20261227, invoicesFollowOrders: false, refundStatuses: ['delivered'], refundsMayExceed: false },
  { n: 3, seed: 20261228, invoicesFollowOrders: true, refundStatuses: ['delivered', 'shipped'], refundsMayExceed: false },
  { n: 4, seed: 20261229, invoicesFollowOrders: false, refundStatuses: ['delivered'], refundsMayExceed: false },
  { n: 5, seed: 20261230, invoicesFollowOrders: true, refundStatuses: ['delivered', 'paid', 'shipped'], refundsMayExceed: true },
]

const cents = (x: number) => Math.round(x * 100) / 100

/** A date between the first order and the last day the data covers. */
const dateIn = (rnd: () => number) => {
  const from = Date.UTC(2026, 7, 3)
  const to = Date.UTC(2026, 11, 16)
  return new Date(from + Math.floor(rnd() * (to - from))).toISOString().slice(0, 10)
}

export const perturb = (recipe: Recipe, file: string): void => {
  copyFileSync(SHOP, file)
  const db = new DatabaseSync(file)
  const rnd = mulberry32(recipe.seed)

  const orders = db.prepare('SELECT id, status, amount_eur, customer_id, order_date FROM orders ORDER BY id').all() as {
    id: number
    status: string
    amount_eur: number
    customer_id: number
    order_date: string
  }[]
  const customers = (db.prepare('SELECT id FROM customers ORDER BY id').all() as { id: number }[]).map((c) => c.id)

  /* ---- 1. the amounts ---- */
  const setOrder = db.prepare('UPDATE orders SET amount_eur = ? WHERE id = ?')
  const setInvoice = db.prepare('UPDATE invoices SET amount_eur = ? WHERE order_id = ?')
  const scaled = new Map<number, number>()
  for (const o of orders) {
    const amount = cents(Math.max(1, o.amount_eur * (0.5 + rnd() * 1.3)))
    scaled.set(o.id, amount)
    setOrder.run(amount, o.id)
    setInvoice.run(recipe.invoicesFollowOrders ? amount : cents(amount * (0.7 + rnd() * 0.6)), o.id)
  }

  /* ---- 2. the refunds, moved to orders that may hold them ---- */
  const eligible = orders.filter((o) => recipe.refundStatuses.includes(o.status)).map((o) => o.id)
  const refunds = db.prepare('SELECT id FROM refunds ORDER BY id').all() as { id: number }[]
  const moveRefund = db.prepare('UPDATE refunds SET order_id = ?, amount_eur = ? WHERE id = ?')
  for (const r of refunds) {
    const target = eligible[Math.floor(rnd() * eligible.length)]
    const cap = scaled.get(target) ?? 100
    const share = recipe.refundsMayExceed && rnd() < 0.3 ? 1.1 + rnd() * 0.4 : 0.1 + rnd() * 0.8
    moveRefund.run(target, cents(cap * share), r.id)
  }

  /* ---- 3. twenty five more orders, each with whatever invoice its status implies ---- */
  const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'] as const
  const nextOrderId = (db.prepare('SELECT MAX(id) AS m FROM orders').get() as { m: number }).m
  const nextInvoiceId = (db.prepare('SELECT MAX(id) AS m FROM invoices').get() as { m: number }).m
  const addOrder = db.prepare('INSERT INTO orders (id, customer_id, order_date, status, amount_eur, cancel_reason, notes) VALUES (?, ?, ?, ?, ?, ?, ?)')
  const addInvoice = db.prepare('INSERT INTO invoices (id, order_id, invoice_no, issued_at, amount_eur, paid) VALUES (?, ?, ?, ?, ?, ?)')
  let invoiceId = nextInvoiceId
  for (let k = 1; k <= 25; k++) {
    const id = nextOrderId + k
    const status = STATUSES[Math.floor(rnd() * STATUSES.length)]
    const amount = cents(20 + rnd() * 900)
    const when = dateIn(rnd)
    addOrder.run(id, customers[Math.floor(rnd() * customers.length)], when, status, amount, status === 'cancelled' ? 'perturbed' : '', '')
    const paidStatus = status === 'paid' || status === 'shipped' || status === 'delivered'
    /*
     * A cancelled order gets no invoice, because a paid one would contradict
     * the glossary and an unpaid one would say nothing. A pending order gets an
     * unpaid invoice about half the time, which is how the committed shop has
     * it and which nothing states either way.
     */
    if (paidStatus || (status === 'pending' && rnd() < 0.5)) {
      invoiceId += 1
      addInvoice.run(
        invoiceId,
        id,
        `INV-P${recipe.n}-${String(k).padStart(3, '0')}`,
        when,
        recipe.invoicesFollowOrders ? amount : cents(amount * (0.7 + rnd() * 0.6)),
        paidStatus ? 1 : 0,
      )
    }
  }
  db.close()
}

/** A content hash over an ordered dump, not over the file's bytes. */
export const contentHash = (file: string): string => {
  const db = new DatabaseSync(file, { readOnly: true })
  const h = createHash('sha256')
  for (const sql of [
    'SELECT id, customer_id, order_date, status, amount_eur FROM orders ORDER BY id',
    'SELECT id, order_id, invoice_no, issued_at, amount_eur, paid FROM invoices ORDER BY id',
    'SELECT id, order_id, amount_eur FROM refunds ORDER BY id',
    'SELECT id, name, city FROM customers ORDER BY id',
  ]) {
    for (const row of db.prepare(sql).all() as Record<string, unknown>[]) h.update(JSON.stringify(Object.values(row)))
  }
  db.close()
  return h.digest('hex').slice(0, 12)
}

/** Build all five, returning where each one is. */
export const buildCopies = (): { recipe: Recipe; file: string; hash: string }[] => {
  if (existsSync(COPIES_DIR)) rmSync(COPIES_DIR, { recursive: true, force: true })
  mkdirSync(COPIES_DIR, { recursive: true })
  return RECIPES.map((recipe) => {
    const file = join(COPIES_DIR, `shop-${recipe.n}.db`)
    perturb(recipe, file)
    return { recipe, file, hash: contentHash(file) }
  })
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  for (const { recipe, file, hash } of buildCopies()) {
    console.log(`copy ${recipe.n}  seed ${recipe.seed}  ${hash}  ${file.slice(root.length + 1)}`)
  }
}
