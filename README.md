# measurelayer

### The definitions did the work. The format they were written in did not.

**[The page is live.](https://broikos-nikos.github.io/measurelayer/)**
Pick a question and watch the same model answer it three ways.

One small model wrote SQL for the same **40** questions about one shop, three times over: with the schema alone, with a **2,443** character markdown glossary, and with an ontology in Turtle carrying the same definitions. It returned the right answer in **26**, **71** and **76** percent of sampled runs.

![One question about gross sales answered three ways. With the schema alone, the query sums every order in the month and returns 7945.81, which the page marks wrong. With the markdown glossary and with the ontology it filters on the three statuses the definitions call paid and returns 7142.44, the amount the shop's own books give](docs/measurelayer.png)

That is the real page, taken by `npm run capture`.

## Neither text is above the other

Both texts are far above the schema alone, and **neither is above the other**. By question majority the glossary beat the schema on **20** questions and lost on **3**; the ontology beat it on **20** and lost on **2**; the ontology and the glossary split **5** to **4**.

| compared | the first wins | the second wins | exact McNemar |
|---|---|---|---|
| the glossary against the schema | 20 | 3 | p 0.0005 |
| the ontology against the schema | 20 | 2 | p 0.0001 |
| the ontology against the glossary | 5 | 4 | p 1 |

The two texts disagree on **9** of the **40** questions, in both directions, with no pattern by term. Only those 9 carry information, and the smallest split of them this test could have called significant is **8 to 1**, which is **17.5** points of 40. So this says the two texts are indistinguishable here, not that they are equivalent: a real gap smaller than that could not have shown.

The gain came from the definitions. It did not come from the format.

## Every sampled run

| what the model was given | runs | right | right, percent | SQL errors |
|---|---|---|---|---|
| the schema alone | 120 | 31 | 26 | 3 |
| the markdown glossary | 120 | 85 | 71 | 9 |
| the ontology | 120 | 91 | 76 | 8 |

Without definitions the model guessed the shop's meaning and guessed wrong: gross sales over every order with the cancelled ones included, "open" as pending only, the average taken over all orders rather than paid ones.

## What definitions cost

They are not free. **3** questions the schema alone got right were lost with the glossary and **2** with the ontology, from longer queries that referenced an unjoined table, dropped the SELECT, or added a filter nobody asked for. Both texts also say that a shipped or delivered order is a paid order, and in both conditions the model still read "paid order" as `status = 'paid'` on **Q21** and **Q26**.

## What "right" means here

A verdict on this page is **the value this database gives**, not a query that asks the right question. The two come apart, and the honest way to say so is with the cases.

* **Q19, "how many orders were cancelled last month".** A query that counts from the start of *this* month is graded right, because on this data this month's cancellations happen to come to the same number as last month's.
* **Q16, "how many customers have an outstanding invoice".** A query that counts unpaid *invoices* rather than customers is graded right, because here the two counts coincide.

Both of those are in the schema-alone column. How many such runs there are in each condition is not measured here: the two above were found by reading, and an audit of this project found coincidences in all three conditions by regrading every right run against perturbed copies of the shop. That regrade is not in this repository, so no count of them is claimed. What a percentage here means is the share of runs that produced the right number on this one shop. The gold query for every question is committed, so a reader can see what the right question was.

## 13 of these queries read the clock

`date('now', '-30 days')`, `strftime('%Y-%m', 'now')` and the like, on **Q18**, **Q19**, **Q23** and **Q35**. Two consequences, and the second is about the figures rather than about the gate.

The gate replays them against a fixed instant on the day they were recorded, because replaying against the live clock answers differently every day: pinned, all 13 reproduce, and under a 2027 clock only 4 of 13 do.

**4 of those 13 runs are graded right because the run happened in December**, on **Q19** and **Q35**. All four ask for this month: a query counting from the start of the current month lands on the right rows in December 2026 and would not in February 2027. The one query here that asks for the last 30 days is wrong in every condition. They are counted in the percentages above exactly as the bench recorded them, and they are named here so that a reader can discount them.

## Right on this shop, or right on any shop

Every percentage above is a count of right answers **on this database**. A
wrong query can give the right number on one database: ask for last month's
cancellations, count this month's, and in a week when the two are equal the
page says right.

So `npm run check:strict` regrades every right run on **five perturbed copies**
of the shop. The copies rescale the amounts, move the refunds to other orders
and add 25 orders, and each one still obeys every rule the glossary and the
schema state or imply: one invoice per order at most, paid, shipped and delivered orders
have a paid invoice, cancelled orders have none, nothing is dated after
2026-12-16. What the glossary does **not** state is left free, deliberately: an
invoice's amount may differ from its order's, refunds may sit on paid and
shipped orders rather than only delivered ones, and on one copy a refund may
exceed its order. Holding those steady would hide exactly the queries this is
looking for, because `SUM(invoices.amount_eur)` is right on every copy where
the amounts always match. Each question's gold is recomputed by running its own
gold query on each copy.

One regularity is held that nothing states, and it is named here rather than
left to be found: no copy gives a pending order a paid invoice. The glossary
names paid, shipped and delivered as the paid orders and says nothing about
pending, so a query that assumes pending means unpaid is not caught by this
gate.

A run is **strictly right** when it is right here and on all five copies.

| | schema | glossary | ontology |
|---|---|---|---|
| right on this shop | 31 of 120, 25.8% | 85 of 120, 70.8% | 91 of 120, 75.8% |
| strictly right | 21, 17.5% | 72, 60.0% | 81, 67.5% |
| right here, wrong on a copy | 10 | 13 | 10 |

**Strictly right: schema 21, glossary 72, ontology 81.** 33 of the 207 right
sampled runs, one in six, were right about this data rather than about the
question. The ordering survives it: the schema loses the largest share, nearly
a third of what it had, and the ontology the smallest.

The base is the sampled runs, 120 per condition, the same base as every
percentage above. The first version of this table counted all 480 runs instead,
and printed its schema percentage directly under the page's 26: two percentages
of two different denominators, one beneath the other.

The headline percentages are not restated in strict terms, because they are
counts of the bench's own verdicts and are quoted elsewhere as such. This
stands beside them rather than replacing them.

## What this is not evidence for

**In all three conditions the model wrote the SQL.** The texts changed what it knew, not who computed the figure. A 71 percent guess is a better guess and still a guess, so nothing here shows that a business figure has stopped being one. The part of this project that would show that, a compiled measure layer where the model picks a defined measure and code assembles the query, is not in this repository yet and has no recorded run, so it is not claimed anywhere on the page.

**The ontology here is Turtle read as text in a prompt.** Nothing reasons over it, validates against it, or serves it to anything. An ontology's other uses, validation, governance and many consumers sharing one definition, are not measured here at all.

## The gates

```
npm run check:replay      re-runs all 480 recorded queries against the committed
                          database, compares every row, and recomputes every
                          verdict with the bench's own grading rule
npm run check:claims      every figure in this README, the page head and the
                          About box against the committed runs
npm run check:page        every figure on the rendered page, the three columns in
                          the order they appear on screen, and both texts whole
npm run check:fold        the comparison begins on the first screen at two widths
npm run check:targets     every control at least 24 by 24 at three widths
```

`check:replay` is the one this project needed most. The percentages above are counts of a verdict, so a verdict nobody recomputed is a percentage nobody checked. It reimplements the bench's rule rather than trusting the flag: a scalar answer is right when one row carries a value within a cent and a part in ten thousand of the gold, and a list answer is right when the set of values in any one column equals the gold set.

## The run behind the figures

One model, **Qwen3-4B-Instruct-2507 Q4_K_M**, recorded **2026-12-21**: 40 questions, **3** sampled trials each at temperature **0.7** plus one greedy trial, over one synthetic shop of **40** customers, **200** orders, **150** invoices and **10** refunds. The questions, both texts and the gold answers were written by the same hand.

Licensed MIT.

**`M25B_BENCH`** is the one environment variable a reader ever sets. Set it to
the bench directory that recorded these runs and `npm run build:runs` rebuilds
`src/generated/runs.json` from it, together with the sha256 of every source file
it read. The bench is not committed, so the committed slice is what the page and
every gate read.

`MEASURELAYER_URL` is read as well, by the browser gates, and `npm run verify` sets it
itself so that one preview server answers all of them. Nobody sets it by hand,
which is why the workspace gate that holds switches to being named leaves it
out, and why the sentence above used to say this repository reads one variable
and was wrong.

