# Fable decisions: spec review of F-035 (Search the web) and F-036 (Meaning popup)

2026-12-07. Decided in the learner's place (`docs/orchestration.md`, "Fable reviews for the
learner"), on `docs/reviews/spec-review-F-035.md` and `spec-review-F-036.md`, round 1. Guide:
stable first, local only, lean. Both specs are edited with these decisions and set to
`status: ready`; `release: unplaced` stays.

## Left for the learner
| What | Why it is the learner's |
|---|---|
| Release placement of F-035 and of F-036 | ROADMAP decision. Neither is in a ROADMAP release list yet |
| Nothing else. No new scope was added and no ROADMAP decision other than D15 changes | |

Good to know, not a decision:
- F-036 can still stop at its first step: spike S1 checks WordNet's licence, release and size. I
  had no web access, so every fact about the data set is unconfirmed. If S1 fails, a different
  data set (Wiktionary-derived, CC BY-SA) is a learner decision.
- WordNet has no entries for words like `the`, `of`, `and`, or for most names. The popup says
  "No entry" and offers the web search.
- No second spec-review round has read the new wording. I checked both specs against the Gate 1
  checklist myself (end of this file).

## D15 amendment: written
The learner approved it on 2026-12-07 (asked for web search after being told it changes D15).
- `ROADMAP.md` D15: the decision text gains the user-started web search without a question, and
  "Trust rests on" gains "the page sends text and a site id, never a URL; main builds the URL
  from fixed templates, so the text is only a query value".
- `CLAUDE.md`, Electron security baseline: the `shell.openExternal` line now names the second
  caller, F-035's `search:open`, with an `https:` URL main builds from fixed templates.
- `CLAUDE.md` Hard rule 1 is **not** changed. It stays true: the app makes no network call, and
  its sentence about PDF links is still right. The brief named only the baseline line.

## Build order
```
F-033 (Team C, being built) ──merge──► F-035 ──merge──► F-036 (spike S1 first)
```
- **F-035 starts only after F-033 merges into `main`.** Both change `src/shared/ipc.ts`
  (`Settings`), `src/main/saved/app-files.ts` and the Settings panel with its e2e.
- **F-036 after F-035.** They share the pill, its room constants, `ipc.ts`, the preload, the input
  map and the text rule. F-036 also tests the popup in F-033's look, so F-033 is in its
  `depends_on`.
- Neither feature adds a CSS token (F-033 AC-4 pins the token set).

## F-035 decisions

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| 1 | Q1, finding 1: ask before each search? | **No question.** D15 amended as above | Learner approved. The reader pressed Search on text they chose; main builds the URL |
| 2 | Q2: key | **`S`**, no `Ctrl`/`Alt`/`Meta`; `Shift+S` acts as `S` | Free in every map; `Ctrl+S` stays free for later; Caps Lock must not break it |
| 3 | Q3, finding 9: sites | Google (default), DuckDuckGo, Bing, **`Wikipedia (English)`**; labels and the control (`Search site` select) are named in the spec | As recommended; the label says what the reader gets |
| 4 | Q4: text cap | 300 code points sent, 10,000 characters accepted, with the toast | As recommended |
| 5 | Q5, finding 3: scanned pages | **Text selections and text highlights on OCR-read pages are in.** Area selections and area highlights stay out. New AC-2 case on `ocr-text.pdf` | F-020 is done: those are ordinary text selections with F-008's pill. Leaving them out would need extra code and would surprise the reader. Not new scope: it is the same "selected text" |
| 6 | Q6: highlights panel rows | No (backlog) | Lean |
| 7 | Finding 2 (blocker): CLAUDE.md and F-028 | CLAUDE.md baseline line changed now. **F-028's sweep is not narrowed:** `searchWeb` stays in "calls every preload function". With junk arguments it must refuse, and **main refuses `search:open` while the link question is open**, so "dialog open → nothing but Open opens the browser" still holds in full. F-028 AC-3 gains one sentence at F-035's Gate 2; the tester adds two cases, removes none | The reviewer proposed leaving `searchWeb` out of the sweep. Keeping it in is stronger and costs one check in main. No test is weakened |
| 8 | Finding 2a: rate limit on `search:open` | **Yes: one opened search per 1,000 ms in main.** A valid call inside that time opens nothing, resolves `'too-soon'`, logs, shows no toast. Pure limiter, fake clock in the unit test; no new test hook (e2e waits 1,000 ms between searches) | The channel needs no user gesture, so a page gone wrong could open tabs in a loop. Also makes a double press open one tab. Cost: three short waits in e2e |
| 9 | Finding 2b | Main passes `url.href` of the parsed `URL`, never the pre-parse string (AC-7) | The checked value is the opened value |
| 10 | Finding 4: browser failure | In AC-1: recorder set to reject → the toast, view unchanged | Error state now traceable |
| 11 | Finding 5: soft hyphens | **One rule for both specs:** `normalizeLookupText` in `src/shared/lookup-text.ts`: soft hyphens (U+00AD) removed, whitespace runs to one space, trimmed; case kept. Main uses it for `search:open` and `meaning:lookup`. A real hyphen at a line end is left alone here | A soft hyphen is invisible; turning it into a space split words. `src/shared/` because main and the renderer both need it. F-014's `lib/search-text.ts` is not reused: it lowercases and keeps a position map |
| 12 | Finding 6: key details | Row goes into `docs/releases/v0.2.md` "Input map additions" at Gate 2; modifiers as in 2; `S` works with focus on a button or in the highlights panel; blocked while `modalOpen` and while the link question is open (one line added to F-028's AC-5 e2e) | The builder no longer guesses |
| 13 | Finding 7: bundled ACs | Seven ACs: AC-2 split into "search a highlight" and "when nothing happens"; old AC-3..AC-6 are now AC-4..AC-7 | A failure names one behaviour |
| 14 | Finding 8 (nice) | Disabled when the text has no letter and no digit; title `Nothing to search`; in AC-5 and its e2e | Cheap |
| 15 | Extra | A text that is empty after the rule is refused by main too. `depends_on` gains F-020. The Out backlog lines are in `docs/backlog.md` | |

## F-036 decisions

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| 1 | Q1, finding 2 (blocker): data set | **WordNet 3.1 (database files).** All facts unconfirmed here, so **spike S1** comes first: the planner records release, source, SHA-256, size and licence text in `docs/stack.md`, from the publisher's own pages. Pass: the licence allows shipping a derived index in a free app with the notice; release 3.1 (3.0 only if 3.1 can't be had, and say so); raw files at most 60 MB. **Fail or unreachable → the pipeline stops.** No mirror, no other data set | Simple licence, as the draft and the review both recommend. I could not verify it, so the spec makes verifying it the first, cheap step. Wiktionary's CC BY-SA duties are a learner decision, never a silent fallback |
| 2 | Finding 2: what is committed | Script, built index and licence file (`resources/dictionary/`) are committed; raw files are not (git-ignored `dictionary-src/`, hash checked by the script). `npm run dictionary` by hand; no npm dependency | Tests and packaging need the index in every worktree; one file of at most 15 MB that rarely changes. Raw files would add up to 60 MB to every worktree for nothing |
| 3 | Finding 2: test words | Fixed in the spec and checked by **spike S2** against the built index: `run`, `Run`, `children`→`child`, `walked`→`walk`, `running` (own entry), `florbish` (none), `look up`. A miss stops the pipeline | The draft's `running` → `Form of "run"` is probably wrong for WordNet, which lists `running` itself. Rule now: an exact entry wins; a base form is used only when there is none |
| 4 | Q5, finding 1 (blocker): budgets | **300 ms** cold (median of 3 app starts), **100 ms** warm (median of 20), **20 MB** growth in main after the first lookup, **5 MB** between lookup 1 and 50, index file at most **15 MB**. Metric: main's working set (`Browser` part of the existing `workingSetByType` helper), levels as medians of 21 samples (F-032's rule). `@slow`, run alone | The review's numbers, accepted: 50 MB would pass with the whole file loaded. The existing helper is used instead of a new "private bytes" metric. Cold start can be measured once per app start, so its median is over starts. 15 MB is my bound for the package growth; S2 measures it |
| 5 | Q4: where lookup runs | Main, async reads, loaded on first press. **No worker.** S2 measures a cold lookup (limit 150 ms in a bare Node process); over the limit stops the pipeline | A worker on a guess is not lean |
| 6 | Finding 3 (blocker): AC-5 | Rewritten: file open count 0 without a lookup, 1 after the first and after 50; the numbers above. "Frees nothing it shouldn't" is deleted | Observable |
| 7 | Q6, finding 4 (blocker): F-033 | No own style. AC-7 runs with `look` `classic` and `japanese`; existing tokens only. F-033 added to `depends_on` | F-033 is being built, so "if built" is gone |
| 8 | Q2, finding 5: key and `Escape` | **`D`**, modifiers like `S`. `Escape` closes the popup as its second step (after go-to-page). `D` again for the same text keeps the popup; for another selection it replaces the content. Files named for Gate 2 | As recommended |
| 9 | Q3, finding 9: limits | At most 4 words and 80 characters; words are whitespace-separated, a hyphenated word is one; no Latin letter → "No entry" without a read | |
| 10 | Q7 | Bundled, as an extra resource in `electron-builder.yml`; licence file beside it; the popup shows the credit `WordNet` | Offline from the first run. The credit is one muted line |
| 11 | Finding 6: error state, "Show more" | Error state is in AC-4 (unreadable-index hook; result `status: 'unreadable'`). First 4 senses, "Show more" shows the rest (12 at most); the card is at most 320 px high and scrolls inside beyond that. **The loading state is removed** | Lookups are inside 300 ms by AC-5, so a "Looking up…" line would need a test hook for a state that should never show |
| 12 | Finding 7: keyboard and ARIA | `role="region"`, `aria-label` `Meaning of "<text>"`, `aria-live="polite"`; `Tab` order Show more → Search the web → Close; `Escape` inside returns focus to the "Meaning" button | `region`, not `dialog`: the popup is not modal and other code and tests look for dialogs |
| 13 | Finding 8: F-035 link, highlights | The link sends the selection's text through F-035's rule (not the headword). **`D` with only a selected highlight does nothing** and the highlight pill row has no "Meaning" button (backlog) | Smallest first step. A highlight is often a sentence; the word can be selected directly |
| 14 | Shared text rule, real hyphens | Lookup rule step (2): `well- known` → `well-known`, then `infor- mation` → `information`, tried only after the text as it is | Replaces the draft's vague "hyphenated line breaks removed" with an order that keeps real hyphenated words |
| 15 | OCR text selections | In, like F-035 | Same reason as F-035 row 5 |
| 16 | Finding 10 (nice) | Resize and zoom close the popup: in AC-2 | Cheap |
| 17 | Extra | AC-6 gains a text-not-HTML unit case. Seven ACs kept. Backlog lines added | |

## Gate 1 check after the edits
| Item | F-035 | F-036 |
|---|---|---|
| ACs Given/When/Then, observable, no vague words | yes | yes (every budget is a number with a method) |
| Error, empty, loading states | toast on failure; disabled button | no entry, error; loading removed on purpose |
| Both directions; keys checked against the input map | yes | yes |
| Saved data through F-023 | `searchSite` | nothing saved |
| Test plan maps every AC; fixtures exist | yes | yes; the plan may add one generated fixture page for the test words |
| Dependencies ready or done | yes | F-033 and F-035 are `ready`; build order above |
| Open questions empty | yes | yes |
