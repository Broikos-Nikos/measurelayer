/**
 * What may not ship in a source file, whatever the code around it does.
 *
 *   npm run check:source
 *
 * 1. **An invisible character.** In a sibling repository a regex meant to hold
 *    `\b` arrived through a shell heredoc as a real backspace byte, so the gate
 *    it belonged to could never match anything and passed for days. A character
 *    nobody can see is a character nobody can review: one that is wanted is
 *    written as an escape. Counted: the C0 controls but tab, newline and
 *    carriage return, the spaces nobody can tell from a space (U+00A0, U+2000 to U+200A,
 *    U+202F, U+205F, U+3000), U+200B to U+200F, and the byte order mark.
 * 2. **A path on the machine that wrote it.** `C:\` or a home directory in a
 *    shipped file is a leak and a build that only works there.
 * 3. **A dash used as punctuation** in prose a reader sees: the README, the HTML
 *    and the page script's strings, which until the audit it claimed and did
 *    not do. A spaced hyphen, or an en or em dash anywhere.
 */
import { readFileSync, globSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u00a0\u2000-\u200f\u202f\u205f\u3000\ufeff]/
const LOCAL_PATH = /[A-Za-z]:[\\/](?:Users|xampp|Windows)|\/(?:home|Users)\/[a-z]/i
const EN_EM = /[\u2013\u2014]/
const SPACED_HYPHEN = / -{1,2} /

/*
 * One spelling for a path, because globSync returns `src\main.ts` on Windows
 * and `src/main.ts` everywhere else. The first version of the page-script rule
 * compared against the forward slash form and never matched a single file on
 * the machine it was written on: the gate passed with the break in place, which
 * is the quietest way a gate can be wrong.
 */
const slash = (p: string): string => p.replace(/\\/g, '/')

const files = [
  ...globSync('src/**/*.{ts,css}', { cwd: root }),
  ...globSync('tools/**/*.{ts,mjs}', { cwd: root }),
  'index.html', 'README.md', 'package.json', 'vite.config.ts', '.github/workflows/pages.yml',
  ...globSync('docs/**/*.{md,json}', { cwd: root }),
]
const prose = new Set(['README.md', 'index.html', ...globSync('docs/**/*.md', { cwd: root }).map(slash)])

/*
 * The page script's own strings, which this file's header has always said it
 * scans and did not. Only the strings: a hyphen between two expressions is
 * arithmetic, and `a - b` in code is not a dash used as punctuation. The audit
 * found the claim without the check, which is the shape this workspace keeps
 * finding in its own headers.
 */
const SCRIPT_PROSE = 'src/main.ts'
/* A template literal's ${...} holds an expression, not prose: `${d - k}` is
   arithmetic and the first version of this rule reported it as a dash. */
const withoutInterpolations = (literal: string): string => literal.replace(/\$\{[^}]*\}/g, '')

const stringsOf = (text: string): string[] => [
  ...(text.match(/'(?:[^'\\\n]|\\.)*'/g) ?? []),
  ...(text.match(/"(?:[^"\\\n]|\\.)*"/g) ?? []),
  ...(text.match(/`(?:[^`\\]|\\.)*`/gs) ?? []),
]

const fails: string[] = []
for (const raw of files) {
  const rel = slash(raw)
  let text: string
  try { text = readFileSync(resolve(root, raw), 'utf8') } catch { continue }
  let inCode = false
  text.split('\n').forEach((line, i) => {
    const at = `${rel}:${i + 1}`
    if (INVISIBLE.test(line)) fails.push(`${at} carries an invisible character: write it as an escape`)
    // this file names the patterns it looks for, so it is the one place they may appear
    if (rel.endsWith('check-source.ts')) return
    if (LOCAL_PATH.test(line)) fails.push(`${at} names a path on this machine: ${line.trim().slice(0, 80)}`)
    if (EN_EM.test(line)) fails.push(`${at} has an en or em dash`)
    if (/^\s*```/.test(line)) inCode = !inCode
    if (prose.has(rel) && !inCode && SPACED_HYPHEN.test(line.replace(/`[^`]*`/g, ''))) fails.push(`${at} uses a hyphen as a dash: ${line.trim().slice(0, 80)}`)

  })

  /*
   * The page script's strings, over the whole file rather than line by line.
   * A template literal spanning two lines was never scanned by the per-line
   * version, and the audit slipped a dash through one.
   */
  if (rel === SCRIPT_PROSE) {
    for (const literal of stringsOf(text)) {
      if (SPACED_HYPHEN.test(withoutInterpolations(literal))) {
        const at = `${rel}:${text.slice(0, text.indexOf(literal)).split('\n').length}`
        fails.push(`${at} has a hyphen as a dash inside a string a reader sees: ${literal.replace(/\s+/g, ' ').trim().slice(0, 80)}`)
      }
    }
  }
}
if (fails.length) { console.error(fails.map((f) => 'FAIL  ' + f).join('\n')); process.exit(1) }
console.log(`check:source ok: ${files.length} files, no invisible character, no local path, no dash as punctuation`)
