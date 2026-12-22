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
