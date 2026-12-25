---
id: F-036
title: Meaning popup
release: v0.8
status: done (review)
depends_on: [F-004, F-008, F-020, F-022, F-033, F-035]
---

Gate 1: decided by Fable in the learner's place on 2026-12-07
(`docs/reviews/fable-decisions-F-035-F-036.md`, on `docs/reviews/spec-review-F-036.md` round 1).
Release placement is the learner's. **The build starts with spike S1 (the data set's licence,
release and size); the pipeline stops if it fails.**

## User story
As a reader who meets an unknown word, I want a small popup with its meaning, shown only when I ask,
so that I understand it without leaving the book or going online (learner request 2026-12-07: "a small
popup window which is not annoying, where I can read the meaning"; feature ideas 2026-11-29, idea 12
"Offline dictionary"; learner: "Both ideas are good").

## Build order
- **After F-033 and F-035 have merged into `main`**, in that order: F-033 (Team C, being built),
  then F-035, then F-036. F-035 and F-036 change the same selection pill, pill room constants,
  `ipc.ts`, preload and input map, so they never run in parallel.
- The pipeline runs with `runSpikes: true`. Spike S1 comes first and needs no app code.
- F-036 adds **no CSS token** (F-033 AC-4 pins the token set of each Japanese block).

## Scope
In:
- A "Meaning" action for a selected word or short phrase (at most 4 words) on a text page, or on a
  scanned page that OCR has read (F-020), started by a button in the selection pill or a key (`D`);
  nothing opens on selecting alone
- A small, non-modal popup placed near the selection that never covers the selected text, with the
  entries from a bundled offline English dictionary, and a "Search the web" link (F-035)
- Closes on `Escape`, a click away, a page turn, a resize or a zoom; no scrim, no focus trap
- Plain "No entry" state that offers the web search; an error state when the data can't be read
- Lookup in main from a compact local index, read on the first lookup; memory and time budgets
- English only

Out (the backlog lines are in `docs/backlog.md`, 2026-12-07):
- Whole-sentence explanation or translation: needs an online service, which breaks local-only
- Languages other than English; word lists for other languages; translation between languages
- Selections longer than 4 words or 80 characters (the button is disabled, with a hint)
- Area selections (no text)
- The meaning of a selected highlight: the highlight pill row has no "Meaning" button and `D` does
  nothing with only a highlight selected (select the word itself)
- Pronunciation audio, images, saving a word list or flashcards
- A dictionary editor, user dictionaries, or downloading dictionaries at run time
- Looking a word up by hovering or double-clicking (nothing opens on selection alone)
- Opening the popup from the highlights panel, notes or the library

## Acceptance criteria
- AC-1 (found): Given `highlight-text.pdf` open and the selected word `run` (the plan names the
  word of the fixture; see "Test words"), when I click "Meaning" in the pill (or press `D`), then
  a popup appears near the word showing the headword, and for each sense its part of speech and
  definition, numbered, the first 4 senses only; "Show more" reveals the rest (12 at most) and
  then is gone; a word with 4 senses or fewer has no "Show more"; 0 blocked requests; nothing
  opens when I only select the word.
- AC-2 (not in the way): Given the popup is open, then its box does not intersect the selection's
  rectangles (below the selection's last line; above the first line only when there is no room
  below; kept at least 8 px inside the window), there is no scrim, its role is `region` (no
  `dialog` role, no `aria-modal`), focus stays where it was, and `←`, `→` and the wheel still
  work. When I press `Escape`, click outside the popup, turn the spread by any input, resize the
  window or change the zoom, then the popup closes. `Escape` closes only the popup; the selection
  stays until the next `Escape`. `D` again for the same text keeps the one popup as it is (no
  second popup, no flicker); `D` for another selection replaces its content.
- AC-3 (limits and word forms): Given a selection of 5 words or more, or over 80 characters, then
  "Meaning" is disabled with the title `Select up to 4 words` and `D` does nothing. Given no
  selection, an area selection, or only a selected highlight, then there is no "Meaning" button
  and `D` does nothing; with focus in go-to-page or a note `D` types as normal; with `Ctrl`, `Alt`
  or `Meta` held, while `modalOpen`, or while the link question is open, `D` does nothing. Given
  `Run` (another case), then the popup shows the entry `run` with no "Form of" line. Given
  `children` or `walked` (forms with no entry of their own), then the popup shows the entry
  `child` or `walk` with the line `Form of "child"` or `Form of "walk"`. Given `running` (a form
  that has its own entry), then the popup shows the entry `running`, no "Form of" line.
- AC-4 (no entry, error, web link): Given the selected text `florbish` (no entry), then the popup
  says `No entry for "florbish" in the built-in dictionary.`, offers a "Search the web" link, and
  the book view is unchanged. Given a selection with no Latin letter (a number, CJK or Arabic
  text), then the same "No entry" state. Given the test hook makes the index unreadable, when I
  press `D`, then the popup says `The dictionary couldn't be read.` with the same link, one log
  line records it, and paging, zoom and highlighting keep working. Given the link in any of the
  three states is clicked, then `search:open` is called once with the selection's text (F-035's
  text rule and site setting) and the popup closes.
- AC-5 (lazy and within budget): Given a session where I never press "Meaning", then the index
  file is never opened (the test hook's open count is 0). Given the first lookup, then the file
  is opened once; after 50 lookups of different words the open count is still 1. Given the
  measured run (alone, `@slow`): the first lookup after an app start shows the popup within
  **300 ms** (median of 3 app starts); later lookups within **100 ms** (median of 20 presses of
  `D` on single words); main's working set grows by at most **20 MB** from before the first
  lookup to after it, and by at most **5 MB** between lookup 1 and lookup 50. The index file is
  at most **15 MB**. The licence file is shipped beside the index.
- AC-6 (refused calls): Given a page-side call to `meaning:lookup` with a non-string, a text that
  is empty after F-035's text rule, a text over 80 characters, more than 4 words, an extra
  argument, or any sender other than the main window's webContents, then it rejects, opens and
  reads no data, and logs one line naming the channel, the field and the reason (never the text).
  The result is data only (plain strings); the popup draws them as text, never as HTML: an entry
  whose text holds `<img src=x onerror=...>` (unit test with a made-up result) shows those
  characters and creates no element.
- AC-7 (looks, keyboard, copy): Given each theme with `look` set to `classic` and to `japanese`
  (F-033), and both reading directions, then the popup's text meets the `ui-design` contrast
  rule, it uses only tokens that exist today (no new token), it is at most 360 px wide and at
  most 320 px high (or the window height minus 16 px, if that is less) and scrolls inside itself
  beyond that. `Tab` from the pill's last button reaches, in order, "Show more" (when shown),
  "Search the web" and the close button; `Enter` or `Space` on the close button, or `Escape` with
  focus inside, closes the popup and puts focus back on the "Meaning" button. The popup's text
  can be selected with the mouse and copied with `Ctrl+C`, and doing so does not close it.

## Data and interfaces
- **Data set (decided: WordNet; every fact about it is UNCONFIRMED until spike S1):** Princeton
  **WordNet 3.1**, the database files only (the `dict` folder: `index.*`, `data.*`, `*.exc`).
  Expected, to be verified: the WordNet licence allows use, copying and redistribution, also of a
  derived file, without a fee, when its copyright notice ships with it; about 10 to 40 MB raw.
  A Wiktionary-derived set (CC BY-SA, share-alike, an attribution screen) is **not** a fallback
  the builder may take: it would be a new decision for the learner.
- **Spike S1 (the planner, before anything is added to the repository; no app code):** from the
  publisher's own pages, record in `docs/stack.md`: the exact release, the download address, the
  archive's SHA-256 and size, the full licence text, and that the `*.exc` word-form tables are in
  it. It passes only if all of these hold: (a) the licence text allows shipping a derived index
  inside a free app with the notice; (b) the release is 3.1 (or 3.0, if 3.1's files can't be had
  from the publisher; say which); (c) the raw files are at most 60 MB. **If any fails, or the
  planner can't reach the publisher's pages, the pipeline stops and reports**; nothing is
  downloaded from a mirror and no other data set is tried.
- **Spike S2 (after S1; a script only, no app code):** build the index from the raw files and
  measure: the index size (limit 15 MB); a cold lookup in a fresh Node process (file opened, word
  table read, one entry read; limit 150 ms, which leaves half of AC-5's 300 ms for the IPC and
  the popup); the process's memory growth after it (limit 20 MB); and the test words below. **If
  a limit or a test word fails, stop and report** with the numbers; the budgets are changed only
  by a decision, not by the builder.
- **Test words (S2 checks each against the built index; the ACs use them):** `run` has at least
  one noun sense and one verb sense and more than 4 senses; `children` has no entry of its own
  and maps to `child`; `walked` has none and maps to `walk`; `running` has its own entry;
  `florbish` has none; `look up` (two words) has an entry. The plan adds any of these words that
  `highlight-text.pdf` lacks through a new generated fixture page (`npm run fixtures`, listed in
  `FIXTURES.md`), not by changing existing fixture text.
- **What is committed:** the build script (`scripts/`), the built index and the licence file
  (`resources/dictionary/`: `wordnet.idx`, `WORDNET-LICENSE.txt`), and the facts in
  `docs/stack.md`. The raw WordNet files are **not** committed: they sit in a git-ignored folder
  (`dictionary-src/`), fetched once by hand, and the script checks their SHA-256 before it builds.
  `npm run dictionary` builds the index; it is run by hand only when the data set changes, never
  by `npm run build`. No npm dependency is added. No data is downloaded by the app, ever.
- **Packaging (F-018):** `electron-builder.yml` ships `resources/dictionary/` as an extra
  resource; main reads it from `process.resourcesPath` in the packaged app and from the project
  folder otherwise. The package grows by the index and the licence file only (at most 15 MB).
- **Index:** one read-only file: a sorted word table with offsets into a packed definitions
  block, plus the word-form (exception) table. Main opens it on the first lookup, keeps the handle
  and the word table in memory, and reads one entry's bytes per lookup. Format and its version
  number are decided in the plan; not a saved file in `userData`, so F-023 does not apply.
- **IPC (`src/shared/ipc.ts`):**

  | Channel | Arguments → result |
  |---|---|
  | `meaning:lookup` | `(text: unknown)` → `{ status: 'found', headword: string, formOf: string \| null, senses: { pos: string, gloss: string, example: string \| null }[] } \| { status: 'none' } \| { status: 'unreadable' }`; rejects on a refused argument or sender |

- **Lookup rule (main, a pure function over the index, unit-tested):** the text goes through
  F-035's `normalizeLookupText`, then lowercase. Words are the whitespace-separated pieces; a
  hyphenated word is one word. Steps, the first hit wins: (1) the text as it is (words joined the
  way the index stores phrases); (2) if it has a hyphen followed by a space (a word broken at a
  line end), the text with that space removed (`well- known` → `well-known`), then with the
  hyphen and the space removed (`infor- mation` → `information`); (3) the base form from the data's
  own word-form rules (the exception table, then the ending rules), with `formOf` set to the base
  word. A hit in (1) or (2) has `formOf: null`. At most 12 senses, in the data's order. A text
  with no Latin letter is `none` without a read.
- **Budgets (set here; changed only by a decision):** the numbers in AC-5. How they are measured:
  time is from the key press to the popup being in the page, read in the renderer with
  `performance.now()` through the test hook. Memory is main's working set, the `Browser` part of
  `workingSetByType` (`e2e/helpers/render-window.ts`, `app.getAppMetrics()`), and each level is a
  median of 21 samples, as F-032's memory measurement rule says; two single samples are never
  compared. The measured test is `@slow`, runs alone ("One full e2e at a time"), once in this
  feature's pipeline and at the release gate, on the machine of the F-032 measurements. Nothing
  in the renderer holds the data: the preload exposes only `lookupMeaning`.
- **Where it runs:** main, with async file reads, loaded on the first press. If S2's cold lookup is
  over its limit the pipeline stops (above); a worker is not built on a guess.
- **Preload:** `lookupMeaning(text)`.
- **Web link:** the popup calls F-035's `searchWeb(text, site)` with the selection's text (not the
  headword), so the search and the lookup start from the same text.
- **Logging (D10):** `[meaning] <found|none|unreadable> (<n> words)` or `[meaning] rejected
  (<field>: <reason>)`; never the text.
- **Input map:** adds `D` → "Show the meaning of the selected word or phrase" (both directions;
  nothing without a text selection of at most 4 words; no `Ctrl`, `Alt` or `Meta`; `Shift+D` acts
  as `D`; typing in a text input keeps `D`; a focused button keeps only `Space` and `Enter`, so
  `D` works there; nothing while `modalOpen` or while the link question is open). `Escape` gains
  a step, second in its order: after "closes go-to-page" comes "closes the meaning popup", then
  the existing steps. Checked: `D` clashes with no row in F-004, F-006, F-010, F-014, F-016, F-022
  or `docs/releases/v0.2.md`.
- **Test hooks (test mode only):** the popup's state (open, rect, the time from press to shown);
  the index file's open count; a switch that makes the index path unreadable; the
  `shell.openExternal` recorder (F-025). Memory comes from the existing e2e helper.

## Specs and files updated at Gate 2
- `docs/releases/v0.2.md` "Input map additions": the `D` row (owner F-036) and the changed
  `Escape` row.
- `docs/stack.md`: the data set's facts from S1 and the measured numbers from S2.
- F-028's AC-5 e2e gains one line: `D` does nothing while the question is open.

## UI
- **Button:** "Meaning" (lucide `BookOpen` icon, `--text-xs`) in the selection pill after
  "Highlight" and "Search"; title `Meaning (D)`, or `Select up to 4 words` when disabled; keeps
  the selection when pressed. The pill room constants grow by its width
- **Popup:** a small card (at most 360 px wide and 320 px high, `--surface`, border, soft shadow,
  8 px radius; existing tokens only), `role="region"`, `aria-label` `Meaning of "<text>"`
  (only the text's letters, numbers, spaces, apostrophes and hyphens: other characters are dropped),
  `aria-live="polite"`, placed in the DOM right after the pill so `Tab` reaches it next. Anchored
  to the selection's last line, below it; above the first line only when there is no room below;
  never over the selected text. Contents: headword (bold); the line `Form of "<base>"` when there
  is one; numbered senses, each with its part of speech in small caps, the definition and an
  example in italics when the data has one; "Show more" after the 4th sense; a "Search the web"
  text link with the `Search` icon; the credit `WordNet` in `--text-muted` at `--text-xs`; a close
  button (`X`, `aria-label` `Close`)
- **States:** found, no entry, error (`The dictionary couldn't be read.`, with a `--danger` icon and the search link).
  No loading state: nothing is shown until the answer arrives, within the AC-5 budget
- **Not annoying:** opens only on button or key; never takes focus by itself; one popup at a
  time; no animation under reduced motion
- Follows the `ui-design` skill (three themes, keyboard, reduced motion) and F-033's look through
  the shared tokens; no style of its own for the Japanese look

## As built (recorded after the F-036 review)
- **No `meaning-words.pdf` under `test-fixtures/`:** `npm run fixtures` makes none; the e2e writes
  its own book of that name through `e2e/helpers/meaning.ts`. This replaces the "new generated
  fixture page" under "Test words".
- **Lookup rule, step (3):** after the ending rules, a base ending in a doubled consonant is also
  tried with one letter less (`stopped` → `stop`, `quizzes` → `quiz`).
- **Pill room:** `HIGHLIGHT_PILL_ROOM_PX` grew from 400 to 520 for the "Meaning" button.
- **Preload:** `lookupMeaning(...args)` passes every argument on, so that main can refuse an extra
  one (AC-6).

## Edge cases
- A selection split across lines or pages (F-029): joined with single spaces (F-035's text rule);
  the popup anchors to the last line shown
- Soft hyphens: removed by the text rule. A word broken at a line end with a real hyphen: the
  lookup rule's step (2)
- Words WordNet does not hold (`the`, `of`, `and`, most names, abbreviations, numbers, non-English
  words): "No entry", with the search offered. A known limit of the data set
- OCR text can be misread: the lookup is for the text as OCR read it
- A word at the window edge or at the top of the page: the popup moves in and, if needed, flips
- Resize or zoom while open: the popup closes (AC-2)
- The dictionary file missing or damaged: the error state; the app keeps working (AC-4)
- Two quick presses of `D`: one popup, no stacking (AC-2)
- The web link pressed less than 1,000 ms after another search: F-035's rate limit answers
  `'too-soon'`; the popup still closes and nothing else shows

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e + unit (sense list, "Show more") | `highlight-text.pdf` or the plan's fixture page |
| AC-2 | e2e (geometry, role, keys, click, page turn, resize, zoom, `D` twice) | same |
| AC-3 | unit (lookup rule and limits table; key rules in `lib/input-map`) + e2e | same; `links.pdf` |
| AC-4 | e2e (recorder; unreadable-index hook) | same |
| AC-5 | unit (lazy open, binary search) + e2e (open count) + one measured `@slow` run, alone; unit (licence file beside the index, listed in `electron-builder.yml`) | same |
| AC-6 | unit (argument table; text-not-HTML) + e2e (sender) | `two-pages.pdf` |
| AC-7 | e2e (three themes, two looks, both directions; `Tab` order, focus return, copy) + a Fable click-through | same |

**Tier guess:** hard (a new data set and its licence, a build step for the index, memory and
time budgets); the review runs on Opus or higher.

## Decided (2026-12-07)
1. Data set: WordNet 3.1, checked by spike S1 before anything is added; no silent fallback.
2. Key: `D`.
3. Phrase limit: at most 4 words and 80 characters.
4. Lookup runs in main, loaded on the first press. No worker.
5. Budgets: 300 ms cold, 100 ms warm, 20 MB after the first lookup, 5 MB growth over 50 lookups,
   index at most 15 MB.
6. No own popup style for the F-033 look: existing tokens only, checked in both looks.
7. The dictionary is bundled (only the built index is committed).
8. `D` with only a selected highlight does nothing (backlog).
9. No loading state; one text rule shared with F-035.

## Open questions
