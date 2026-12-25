# Audits of measurelayer

Commit messages cite identifiers like `ML1`. This is what they refer to.

Findings are filed by the auditor session that reads this project independently, and by this project's own passes. A finding is closed only when something in the tree would fail if it came back, and the row says which gate holds it.

## Before the first commit

The sibling project `actionlayer` took five audit rounds, and the finding that mattered most across all of them was never a wrong figure: it was a gate that could not fail. So the rule here was that no gate is called written until it has been broken on purpose. Eight breaks over six gates, every one of them failing on the rule it was meant to:

| gate | what was broken | what it said |
|---|---|---|
| `check:replay` | one recorded verdict flipped | the recording grades this true and the bench's rule gives false |
| `check:replay` | one recorded row changed by 1 | the rows differ from the recording |
| `check:replay` | one gold answer changed by 1 | the gold query's own result does not grade as its gold answer |
| `check:claims` | one percentage in the README edited | the runs say 71 and the documents say it 0 times |
| `check:page` | the columns reordered with one CSS `order` property | column 1 on screen does not show schema's recorded verdicts |
| `check:page` | the shipped headline reworded | the markup headline and the README headline are different sentences |
| `check:fold` | the masthead padded by 700 pixels | the comparison starts at 1031 against a fold of 800 |
| `check:targets` | the question picker shrunk | 1 of 2 controls are under 24 by 24 |

6 findings, 6 closed.

| id | severity | status | what |
|---|---|---|---|
| `ML1` | medium | fixed, before the first commit | `check:replay`'s first version compared 32 rows from the database with a recording of 20 and reported eight failures against data that was correct. The bench stores `rows[:20]`, so the comparison is capped the same way, and the reason is in the gate's header. |
| `ML2` | medium | fixed, before the first commit | The same version graded a list answer positionally, comparing the first cell with the whole gold list. The bench grades a list as a set over any one column, and a scalar within a cent plus a part in ten thousand. Its rule is reimplemented here and every one of 453 recorded verdicts recomputed from the database agrees with it. |
| `ML3` | low | fixed, before the first commit | The copied `check:capture` asked for a refusal code and two column names, which are the sibling project's concepts, and failed against a correct picture. It reads this project's three conditions and both amounts now. The alt text was corrected to name the columns as the page names them. |
| `ML4` | low | fixed, before the first commit | The README's alt text stated two amounts as typed numbers. Both come from the runs now, the gold and what the schema alone returned, and `check:claims` refuses either if it drifts. |
| `ML5` | low | fixed, before the first commit | The model claim doubled "Q4_K_M", because the recorded model name already carries it. |
| `ML6` | low | fixed, before the first commit | The copied `capture` tool read `.arm__name` across the whole page, which would have included the two texts' headings further down rather than only the three columns in the picture. Scoped to `#arms`. |

## What holds what

| gate | what would fail if it came back |
|---|---|
| `check:replay` | a recorded row, a recorded verdict or a gold answer that the committed database does not give, graded by the bench's own rule |
| `check:claims` | a figure in the README, the page head or the About box that the runs do not produce, in either direction, counted rather than found |
| `check:page` | a figure on the page the runs do not produce, the three columns in the wrong order on screen, a shipped headline that differs from the README's, or either text missing or altered |
| `check:capture` | a README picture of a page that has moved on, or alt text describing something else |
| `check:fold` | the comparison starting below the first screen at either width |
| `check:targets` | a control under 24 by 24 at any of three widths |
| `check:source` | an invisible character, a local path, or a dash used as punctuation |
| `check:licence` | a licence claimed in prose with no file behind it |

## The full pass, 2026-12-22, at `1ea7bb1`

Every figure reproduced. What did not hold was the gates: one blocker, three gate holes, two wording findings and a deeper one about what a verdict means.

13 findings, 13 closed.

| id | severity | status | what |
|---|---|---|---|
| `ML7` | high | fixed | 13 of the 480 recorded queries read the clock. Replayed against the live clock this gate answers differently every day: the audit simulated forward and found the first divergence on 2026-12-25 and nine runs differing from 2027-01-01. Because `npm run build` runs `npm run check`, that is every deploy from the 25th failing, part two's pushes included. The clock is pinned to an instant on 2026-12-21, which reproduces all 13; under a 2027 clock only 4 of 13 still match. Four of those runs were graded right only because the run happened in December, and the page and the README now say so. |
| `ML8` | medium | fixed | An errored run never had its verdict checked, so flipping one to right and moving the README, the head and the About box together passed both this gate and `check:claims`. A query that did not run cannot have returned an answer, and that is asserted now. A deleted run also passed; the set of runs is asserted as one per question, condition, seed and temperature. |
| `ML9` | medium | fixed | Six ways past `check:page`, each confirmed by a break: one CSS `order` swapping two columns, `display: none` on a column whose zero rect sorts first, the same column at zero width, the totals row labels swapped so the page credited the glossary with the ontology's score, an order change applied only at phone width, and the picker hidden. Each column is now held to its own condition by name, must be visible and of a real width with no clipped content, the table rows are held with their labels, and all of it is read at 390 as well as 1400. Reading order is top before left, because at phone width the columns stack and share a left edge. |
| `ML10` | medium | fixed | "About 15 points" was typed in both the README and the page, whitelisted in `check:claims` as the grading rule's tolerance, which it is not, and too small. With 9 discordant questions the smallest split this test could have called significant is 8 to 1, which is 17.5 points of 40. Computed in both places now. |
| `ML11` | medium | fixed | The README's alt text said the definition queries "join paid invoices". All eight of that question's definition runs filter on the three statuses and join nothing. Swapping the two amounts in that sentence also passed both gates, because one asked whether the numbers appear and the other whether they are numbers the runs produce. Each amount is now held to the thing that produced it. |
| `ML12` | medium | fixed | A verdict here is the value this database gives, not a query that asks the right question, and the page said nothing about it. Verified on two: a query counting cancellations from the start of this month is graded right for a question about last month, and one counting unpaid invoices is graded right for a question about customers, because on this shop the numbers coincide. Both are in the schema-alone column, so this flatters the lowest score and does not change the ordering. Said on the page and in its own README section. |
| `ML13` | low | fixed | `check:source` claimed in its header to scan the page script's strings and did not. Adding it found the real reason it had never worked anywhere: `globSync` returns `src\main.ts` on Windows and the comparison was against the forward slash spelling, so the rule matched no file at all on the machine it was written on. Paths are normalised to one spelling, and a template literal's interpolations are excluded because `${d - k}` is arithmetic. |
| `ML14` | low | fixed | The page never said that the measure layer does not exist yet, and the topics `semantic-layer` and `rag` implied it did. The page says it, and both topics are off the list: a topic that promises something is a claim made in metadata where no gate reads. |
| `ML15` | low | fixed | The head and the About box said "of runs" where every figure is over the sampled runs; over all 480 the glossary is 72 rather than 71. Both say sampled runs now. |
| `ML16` | low | fixed | `docs/PUBLISH.md` was not scanned for stray numbers, so an edit to the About box passed every gate. It is scanned, and GitHub's own 350 character limit is named in the produced set rather than whitelisted silently. |
| `ML17` | low | fixed | A heading claimed "the result nobody publishes", which is a claim about the literature and not about this run. It says what the result is instead. |
| `ML18` | low | fixed | Three small departures of the regraded rule from the bench's, none of which changes a verdict here: case sensitivity, rounding a parsed numeric string, and reading the whole result set where the bench's grader stopped at 200 rows. Named in the gate's header. |
| `ML19` | low | fixed | Text copied from the sibling project in the workflow header and in `check:capture`'s own header, describing gates this project does not have. |

Two of the auditor's answers to my own questions are worth keeping here. The set comparison cannot pass on the wrong column, because no set answer in this run has a second column. The 20 row cap hides nothing: only one query exceeds it, and it is wrong either way.

## The re-check of `cbe5081`

Every break from the first round failed as it should. The re-check then found one false sentence of mine and eight more ways past the gates, three of them medium.

9 findings, 9 closed.

| id | severity | status | what |
|---|---|---|---|
| `ML20` | medium | fixed | `ML7` above said "the page and the README now say so" about the four runs that are right only because of December. Neither said anything: those runs were named in a gate's header and nowhere a reader looks. The README has a section on it now and the page a line, both with computed figures, and `check:claims` holds all three. A finding's own row claiming a fix that was not made is worse than the finding. |
| `ML21` | medium | fixed | An empty query still forged a verdict: `if (!r.sql) continue` ran before the errored-run check, so a run with no query graded right was never examined, and moving the README, the head and the About box together passed both gates. Runs with no query or an error are asserted wrong before anything is skipped. No recorded run has an empty query, so this was latent for part two, which records new model-written SQL. |
| `ML22` | medium | fixed | The page's evidence was not held, only its verdict words. Showing the glossary's query in every card, so the schema column displayed a paid-status query beside a wrong verdict, passed both `check:page` and `check:capture`; so did showing the gold answer under every wrong card. Each card's query and answer are now held to the run they belong to. |
| `ML23` | low | fixed | Four more ways to hide a column, each confirmed: `opacity: 0`, moving it to left -2849, an order change applied only between 600 and 900 pixels wide, and `visibility: hidden` on the verdict word, which still reads back through `textContent`. The gate checks effective opacity up the tree, requires each box inside the page's horizontal bounds, checks the computed visibility of every `.verdict`, `.answer` and `.sql`, and reads at 768 as well as 1400 and 390. |
| `ML24` | low | fixed | `pinClock` rewrote `'now'` and nothing else, so `CURRENT_TIMESTAMP`, a double quoted `"now"` or `date()` with no argument would read the machine's clock unpinned. No recorded run uses those spellings and part two will record new ones, so the gate fails on any clock read the pin does not rewrite. |
| `ML25` | low | fixed | `check:source` read the page script line by line, so a template literal spanning two lines was never scanned. It reads whole-file literals now. |
| `ML26` | low | fixed | The README said the two coincidence cases "flatter the condition with the lowest score and do not change the ordering". Only the two cases were verified here; the auditor's own regrade against perturbed shops found coincidences in all three conditions. The sentence says what was verified and that the count is not measured in this repository. |
| `ML27` | low | fixed | Sibling text left in three tool headers: `check:fold` and `capture` described one request answered two ways, and `check:targets` mentioned a heatmap. |
| `ML28` | nit | fixed | The two questions named as right for the wrong reason were typed with nothing asserting they are recorded right. They are checked against the runs, and the gate throws if either stops being a majority-right schema run. |

The auditor also corrected one of its own round-one findings: its `T0` break was a valid cast and broke nothing, so the typechecker was never the hole it looked like. Worth recording in both directions.

### Not done, and why

The strict regrade against perturbed shops is not in this repository. The auditor's method is reproducible and it sent it, and the honest options were to run it or to stop claiming anything that rests on it. The README now rests on nothing that rests on it, and the regrade belongs in part two, where code computes the figures and a measure that survives a perturbed shop is the point rather than an aside.

## The re-check of `e9ce6fa`

It passed. Four lows were open and all four are closed here.

4 findings, 4 closed.

| id | severity | status | what |
|---|---|---|---|
| `ML29` | low | fixed | `strftime('%Y-%m')` with a format and no time value reads the clock, and `node:sqlite` answers it with the current month, so the gate would have gone red in January. It is in the residual clock pattern now. This mattered for part two rather than for these runs, because a model writes whichever spelling it likes. |
| `ML30` | low | fixed | Three more ways to hide a column, each confirmed with a screenshot by the auditor: transparent text, `clip-path: inset(50%)`, and an `::after` overlay painting the column black while every geometric check passed. The gate checks the alpha of computed text colour and hit tests the centre of each name, query, answer and verdict. Two of my own mistakes on the way: the hit test first reported stacked columns as hidden because `elementFromPoint` only answers inside the viewport, and it allowed an ancestor to count as "on top", which is exactly what an overlay on the column is. |
| `ML31` | nit | fixed | The README and the page said a query "asking for the last 30 days, or for this month" lands on the right rows in December. All four right runs ask for this month; the single last-30-days query is wrong in every condition. |
| `ML32` | nit | fixed | `check-fold.ts` still described "the two columns themselves". |

### Where the chasing stops

Eleven ways past `check:page` have now been found and closed, and the gate's header states the remaining shape of the gap rather than implying there is none: anything that leaves an element topmost at its centre with its text coloured, while making it unreadable some other way, is not caught. A screenshot comparison would be the next step and it costs more than it is worth for a page whose figures are held by four other gates.

The residual clock rule reads the query as text, so a clock assembled at run time, `'no' || 'w'`, defeats it. The auditor raised it and called it contrived, which it is, and it is in the gate's header because a known gap belongs where the next reader will look.

