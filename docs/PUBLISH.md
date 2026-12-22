# Publishing measurelayer

Everything the repository needs to exist on GitHub, written down before the repository is created so that creating it is a transcription rather than a series of small decisions taken at the API.

## The About box

**Description**, 350 characters or fewer, and it carries the figures:

> One small model wrote SQL for the same 40 questions about one shop, three times over: with the schema alone, with a 2,443 character markdown glossary, and with an ontology carrying the same definitions. Right in 26, 71 and 76 percent of sampled runs. The two texts are indistinguishable.

**Homepage**: `https://broikos-nikos.github.io/measurelayer/`

**Topics**, ten, the maximum GitHub shows without a fold:

```
text-to-sql  business-glossary  ontology  llm-evaluation  benchmark
sqlite  null-result  typescript  prompt-engineering  data-modeling
```

`text-to-sql` and `business-glossary` are the two that matter. Somebody choosing between a glossary and an ontology for an agent searches one of them, and what they find everywhere else is a vendor's case for the expensive end. What this adds is the comparison on one dataset with both texts in the repository to read.

`semantic-layer` and `rag` were on this list until the audit and are off it. A semantic layer is what the part of this project that is not built yet would be, and a topic that promises it is a claim made in metadata where no gate reads.

`ontology` is on the list because that is what the expensive end is called and because the people looking for this are looking for that word. The README's own headline says the format did not do the work.

## Settings

- **Public**, no wiki, no projects, no discussions. Issues on: a repository whose headline is a null result should be reachable by somebody who disputes it.
- **Pages**: source GitHub Actions, not a branch. A branch source would publish whatever was committed whether the gates passed or not, and `check:replay` is the one that keeps the percentages honest.
- **No default community files.** The MIT LICENSE is committed already.

## The order, and why this order

1. **Create the repository** with the description, homepage and topics above, so the About box is never empty.
2. **Push `main` with the whole history**, every commit authored `Nikos Broikos <broikos.nikolaos@gmail.com>`, none co-authored.
3. **Turn Pages on** and let the workflow run. Nothing is deployed by hand.
4. **Wait for the deploy, then open the live URL in a browser and look at it.** A green deploy is not a working page.
5. **Put the live link in the first screen of the README.**

## What must never be said about this project

- That an ontology beat a glossary, or that a glossary beat an ontology. They split 5 to 4 at p 1.0, which is indistinguishable on 40 paired questions.
- That the shop data desk's rule 1 is repaired, or that a business figure has stopped being a guess. In all three conditions the model wrote the SQL. The compiled measure layer that would show that is not in this repository and has no recorded run.
- That this measures what an ontology is for. The Turtle here is text in a prompt: nothing reasons over it, validates against it, or serves it.
- Anything about a real customer or real money. The shop is synthetic, generated for the test.

## The figures, and where each one comes from

Every number in the README is computed from `src/generated/runs.json` by `tools/figures.ts`, and `npm run check:claims` fails when the prose and the runs disagree in either direction. `npm run check:replay` re-runs every recorded query against the committed database and recomputes every verdict with the bench's own grading rule, so a percentage here is a count somebody can check rather than a number somebody wrote down.
