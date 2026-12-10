---
id: F-035
title: Search the web
release: v0.8
status: done (review)
depends_on: [F-004, F-008, F-020, F-022, F-023, F-028]
---

Gate 1: decided by Fable in the learner's place on 2026-12-07
(`docs/reviews/fable-decisions-F-035-F-036.md`, on `docs/reviews/spec-review-F-035.md` round 1).
Release placement is the learner's.

## User story
As a reader who highlights a sentence or phrase I don't understand, I want a "Search" action on my
selection that opens my browser with a web search for it, so that I can find the meaning without
copying the text by hand (learner request 2026-12-07: "I want the highlighted one to redirect to
Google or something else where I can search for meaning"; learner: "Both ideas are good").

## Build order
- **After F-033 merges into `main`.** F-033 (Team C, being built) changes the same files:
  `src/shared/ipc.ts` (`Settings`), `src/main/saved/app-files.ts` and the Settings panel with its
  e2e spec. F-035 never runs at the same time as F-033.
- **Before F-036.** F-036 reuses this feature's text rule, pill button place and `search:open`.
  The two are built one after the other, never in parallel.
- F-035 adds **no CSS token** (F-033 AC-4 pins the token set of each Japanese block).

## Scope
In:
- A "Search" button in the existing floating pill for a text selection (F-008's "Highlight" pill)
  and for a selected text highlight (F-008's "Delete highlight" pill row), plus one key added to
  the input map (`S`)
- A text selection on a scanned page that OCR has read (F-020) is a text selection like any other:
  it gets the button and the key. So does a text highlight made there
- Nothing happens on selecting alone: the search starts only from the button or the key
- Main builds an https search URL from a fixed list of templates and opens it with
  `shell.openExternal`; the app itself makes no network request
- A "Search site" setting in F-022's settings panel: Google (default), DuckDuckGo, Bing,
  Wikipedia (English)
- Main-side validation: https only, fixed templates, text URL-encoded, length capped, at most one
  search per second, none while the link question (F-028) is open
- One shared text rule for a lookup (`normalizeLookupText`, below), which F-036 reuses
- The D15 amendment (below)

Out (the backlog lines are in `docs/backlog.md`, 2026-12-07):
- Searching from an area selection or an area highlight: it has no text
- Custom search templates or a "type your own site" field: a free template would let any URL out
- Looking the text up inside the app (that is F-036, words and short phrases, offline)
- Whole-sentence explanation or translation inside the app: needs an online service, which breaks
  local-only
- Opening a search for more than one selection at once
- A search history, or saving the searched text anywhere
- Searching from the highlights panel, notes or the library

## D15 amendment (approved by the learner 2026-12-07; written into `ROADMAP.md` and `CLAUDE.md`)
- **`ROADMAP.md` D15, decision:** "... In addition, a **user-started web search** (F-035) opens
  the system's default browser **without** a question: the reader pressed the Search button or key
  on text they selected. Main builds the URL from its fixed list of https search templates; the
  app never loads it itself and makes no network call (learner 2026-12-07)."
- **`ROADMAP.md` D15, "Trust rests on":** gains "For a web search: the page sends text and a site
  id, never a URL; main builds the URL from fixed templates, so the text is only a query value."
- **`CLAUDE.md`, Electron security baseline:** "`shell.openExternal` only from the D15
  confirmation flow (only `http:` and `https:` URLs), or from F-035's `search:open` with an
  `https:` URL that main builds from its fixed search templates".
- Hard rule 1 in `CLAUDE.md` is unchanged and stays true: the app makes no network call; the
  browser does.

## Acceptance criteria
- AC-1 (search a selection): Given `highlight-text.pdf` open and a text selection of 3 words,
  when I click "Search" in the pill (or press `S` with the selection), then `shell.openExternal`
  is called exactly once with `https://www.google.com/search?q=<the words, URL-encoded>`; no
  dialog opens; the book view, selection and zoom are unchanged; 0 blocked requests from the page.
  Given the test recorder is set to reject, when I click "Search", then the toast `Couldn't open
  your browser. Nothing was searched.` shows and the view, selection and zoom are unchanged.
- AC-2 (search a highlight, OCR text): Given an existing text highlight selected (clicked), when
  I click "Search" in its pill or press `S`, then the search opens as in AC-1 for the highlight's
  text, and the highlight stays selected and unchanged on disk. Given `ocr-text.pdf` recognized
  and a text selection of words on a scanned page, when I press `S`, then the search opens as in
  AC-1 for those words.
- AC-3 (when nothing happens): Given no selection and no selected highlight, then `S` does
  nothing; with focus in go-to-page or a note, `S` types as normal and searches nothing; with
  `Ctrl`, `Alt` or `Meta` held, `S` does nothing here (`Shift+S` acts as `S`); while settings is
  open (`modalOpen`) or the link question is open (F-028 AC-5), `S` does nothing; an area
  selection and a selected area highlight show no "Search" button and `S` does nothing. With
  focus on a pill button or in the highlights panel (not in a text input), `S` searches.
- AC-4 (search site): Given Settings, when I change "Search site" to DuckDuckGo, Bing or
  Wikipedia (English) and search again, then the opened URL starts with
  `https://duckduckgo.com/?q=`, `https://www.bing.com/search?q=` or
  `https://en.wikipedia.org/w/index.php?search=`; the choice is in `settings.json` as `searchSite`
  and survives a restart; a missing or unknown stored value is shown and used as Google; a
  `settings.json` with a newer `schemaVersion` keeps the choice in memory only (F-022 AC-6) and
  the file stays byte-identical.
- AC-5 (the text): Given selected text containing `&`, `#`, `?`, `%`, quotes, line breaks, soft
  hyphens, non-Latin letters and spaces, when I search, then the query value is exactly
  `encodeURIComponent(normalizeLookupText(text))` (soft hyphens removed, so `infor` + U+00AD + `mation` is
  searched as `information`; whitespace runs and line breaks become one space;
  trimmed), and the URL has no second parameter and no fragment. Given text longer than 300 code
  points after that rule, then the search uses the first 300 code points and the toast says
  `Searched for the first 300 characters only.`. Given a selection whose text has no letter and
  no digit (only spaces or punctuation), then "Search" is disabled with the title `Nothing to
  search`, `S` does nothing, and nothing opens.
- AC-6 (refused calls): Given a page-side call to `search:open` with a non-string text, a text
  that is empty after the text rule, a text over 10,000 characters, an unknown site id, an extra
  argument, or a call from any sender other than the main window's webContents (the link-question
  view, a frame, another window), then it rejects, `shell.openExternal` is never called, and one
  log line names the channel, the field and the reason (never the text). Given a second valid
  call less than 1,000 ms after one that opened the browser, then it resolves `'too-soon'`, opens
  nothing, logs `[search] rejected (rate: too soon)` and shows no toast. Given the link question
  is open, then a valid call rejects and opens nothing. Given the page calls the existing
  `openExternal(url)` from F-028 with a search URL, then it is still refused (F-028 AC-5
  unchanged: that path is for PDF links and the question only).
- AC-7 (only safe URLs, quiet logs): Given any search, then the only string passed to
  `shell.openExternal` is the `href` of the `URL` main parsed, its protocol is `https:` and its
  host equals the chosen template's host (a unit test over every template and a hostile-text
  table proves the host, path and parameter name never change); nothing with `http:`, `file:`,
  `javascript:` or another scheme is passed; the log line is `[search] <site id>: opened (<n>
  chars)` and the log files contain none of the searched text (D10).

## Data and interfaces
- **Saved data:** `settings.json` gains `searchSite: 'google' | 'duckduckgo' | 'bing' | 'wikipedia'`,
  default `'google'`. A field with a default needs no `schemaVersion` bump (CLAUDE.md); read and
  written through F-023's `createSavedFile` and `patch`; the validator falls back to `'google'`.
- **The text rule (`src/shared/lookup-text.ts`, a pure function with unit tests):**
  `normalizeLookupText(text: string): string` removes every soft hyphen (U+00AD), turns every run
  of whitespace (line breaks included) into one space, and trims. It does not change case and does
  not join a real hyphen at a line end. It is the only rule for "the text of a lookup": main uses
  it in `search:open` and in F-036's `meaning:lookup`; the renderer uses it for the disabled state.
  (`lib/search-text.ts` is F-014's and stays as it is: it lowercases and keeps a position map.)
- **IPC (`src/shared/ipc.ts`):**

  | Channel | Arguments → result |
  |---|---|
  | `search:open` | `(text: unknown, site: unknown)` → `'opened' \| 'truncated' \| 'too-soon'`; rejects on a refused argument, a refused sender, while the link question is open, or when the browser can't be opened |

  `site` is read from the settings store by the renderer and checked again by main against the four
  ids (main does not trust the renderer's word about the URL: the renderer sends no URL at all).
- **Templates (a constant in `src/main/`, the only place a search URL is built):**

  | Id | Template | Label in Settings |
  |---|---|---|
  | `google` | `https://www.google.com/search?q=` | `Google` |
  | `duckduckgo` | `https://duckduckgo.com/?q=` | `DuckDuckGo` |
  | `bing` | `https://www.bing.com/search?q=` | `Bing` |
  | `wikipedia` | `https://en.wikipedia.org/w/index.php?search=` | `Wikipedia (English)` |

- **Main checks, in this order:** the sender is the main window's webContents (`fromPage`); exactly
  two arguments; `text` is a string of at most 10,000 characters (`text.length`); `site` is one of
  the four ids; the link question is not open; `normalizeLookupText(text)` is not empty; the rate
  limit (below); the text is cut to 300 code points and `encodeURIComponent`-encoded; the final
  string is parsed with `new URL` and refused unless `protocol === 'https:'` and the host equals
  the template's host; only then `shell.openExternal(url.href)` (the parsed `href`, never the
  string from before the parse). The call has its own handler; it does not reuse the D15 question
  flow and does not touch `link:open-external`.
- **Rate limit (main):** at most one opened search per 1,000 ms. A valid call inside that time
  opens nothing and resolves `'too-soon'`. The limiter is a pure function that takes the time as an
  argument (unit-tested with a fake clock). Only a call that reached `shell.openExternal` starts
  the 1,000 ms. Why: a page that went wrong can't open browser tabs in a loop, and a double press
  opens one tab.
- **Renderer:** `'too-soon'` shows nothing; a rejection shows the "Couldn't open your browser"
  toast.
- **Preload:** `searchWeb(text, site)`; nothing else new.
- **Test hooks (test mode only):** the existing `shell.openExternal` recorder (F-025), which can
  be set to reject. No new hook; e2e tests that search twice wait 1,000 ms between searches.
- **Logging (D10):** `[search] <site id>: opened (<n> chars)` or `[search] rejected (<field>:
  <reason>)`; never the text, the URL or the book's name.
- **Input map:** adds the row `S` → "Search the web for the selected text or the selected text
  highlight" (both reading directions; nothing without one; no `Ctrl`, `Alt` or `Meta`; `Shift+S`
  acts as `S`; typing in a text input keeps `S`; a focused button keeps only `Space` and `Enter`,
  so `S` works there; nothing while `modalOpen` or while the link question is open). Checked: `S`
  clashes with no row in F-004, F-006, F-010, F-016, F-022 or `docs/releases/v0.2.md`.

## Specs and files updated at Gate 2
- `docs/releases/v0.2.md` "Input map additions": the `S` row, owner F-035 (F-036 adds `D` to the
  same table later).
- `docs/features/F-028-*.md` AC-3 gains: "F-035's `searchWeb` is in the sweep: with junk
  arguments, and with valid arguments while the dialog is open, it opens nothing. A valid
  `searchWeb` call with the dialog closed is F-035's own path and is outside this AC." The sweep in
  `e2e/link-dialog-security.spec.ts` keeps calling every preload function; `searchWeb` is **not**
  left out of it. The tester adds the two `searchWeb` cases; no assertion is removed or loosened.
- F-028's AC-5 e2e gains one line: `S` does nothing while the question is open.

## UI
- **Pill:** a small secondary Button "Search" (lucide `Search` icon, `--text-xs`) next to "Highlight"
  and in the selected-highlight pill row (after the note button, before delete), reachable with
  `Tab`, visible focus ring, title `Search the web (S)`; when disabled, title `Nothing to search`.
  It keeps the page's selection when pressed (no mousedown default), like the other pills. The pill
  room constants grow by its width
- **Settings:** a select with the label `Search site` and the options `Google`, `DuckDuckGo`,
  `Bing`, `Wikipedia (English)`, under the existing settings, with the note
  `Opens your web browser. Book Reader itself stays offline.`
- **After pressing:** the browser opens; the book view stays as it was. The "first 300 characters"
  toast uses F-001's toast stack. No spinner, no dialog
- No new screen and no new CSS token. Follows the `ui-design` skill (three themes, keyboard,
  reduced motion)

## Edge cases
- No default browser or the system refuses to open it: `shell.openExternal` rejects; the toast says
  `Couldn't open your browser. Nothing was searched.` and nothing else changes (AC-1)
- The selection spans two pages (F-029) or several lines: the text is joined as F-008 stores it
- A word broken at a line end with a real hyphen (`infor-` / `mation`): searched as
  `infor- mation`; search sites cope with it. Only soft hyphens are removed
- Selection changed between the click and main's call: the renderer sends the text it had when the
  button or key fired
- OCR text can be misread: the search is for the text as OCR read it
- Right-to-left or CJK text: sent as it is, URL-encoded as UTF-8
- Two quick presses: one browser tab (rate limit)
- Searched text and a book's copyright: it leaves the machine only into the reader's own browser and
  only after their button or key press; the app keeps no copy

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (recorder; recorder set to reject) | `highlight-text.pdf` |
| AC-2 | e2e (recorder) | `highlight-text.pdf`, `ocr-text.pdf` |
| AC-3 | unit (key rules in `lib/input-map`: modifiers, text input, `modalOpen`) + e2e (area selection, link question open) | `highlight-text.pdf`, `scanned.pdf`, `links.pdf` |
| AC-4 | e2e (settings, restart, `schemaVersion` 999 file) | `highlight-text.pdf` |
| AC-5 | unit (`normalizeLookupText`, cap, encode table) + e2e (one truncated case, the disabled button and its title) | `highlight-text.pdf` |
| AC-6 | unit (argument, sender and rate table with a fake clock) + e2e (calls from page, link view, link question open) | `two-pages.pdf`, `links.pdf` |
| AC-7 | unit (every template, hostile texts) + e2e (log has no text) | `highlight-text.pdf` |

**Tier guess:** ordinary; it touches `src/main` (an IPC handler and `shell.openExternal`), so the
review runs on Opus.

## Decided (2026-12-07)
1. No question before a search. The learner approved the D15 amendment on 2026-12-07.
2. Key: `S`.
3. Sites: Google (default), DuckDuckGo, Bing, Wikipedia (English). More sites later by adding a
   template, never a free field.
4. Text cap: 300 code points sent, 10,000 characters accepted from the page, with the toast.
5. Area selections stay out. Text selections on OCR-read pages are in (F-020 is done).
6. No search from the highlights panel rows.
7. Rate limit: one opened search per 1,000 ms; none while the link question is open.

## Open questions
