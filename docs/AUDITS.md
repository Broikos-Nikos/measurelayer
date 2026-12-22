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

