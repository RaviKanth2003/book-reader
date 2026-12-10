# Plan: F-035 Search the web

Date: 2026-12-10. Spec: `docs/features/F-035-search-the-web.md` (status `ready`). Release: v0.8 Look up
(`ROADMAP.md`; there is no `docs/releases/v0.8.md` yet). Depends on F-004, F-008, F-020, F-022, F-023,
F-028 (all built); F-033 is merged (3ef47e7), so the shared files are free.

## Spec problems
1. **"The recorder can be set to reject" does not exist yet.** `stubOpenExternal(app)` in
   `e2e/helpers/links.ts` only records URLs. AC-1's reject case needs a reject switch. Plan: extend that
   helper with an option (`stubOpenExternal(app, { reject: true })`, and a way to flip it). This is
   test tooling in `e2e/helpers`, not main code, so the spec's "no new hook" still holds.
2. **Settings uses radio groups** (`RadioGroup` in `settings-dialog.tsx`); the spec asks for a "select".
   Plan follows the spec: a native `<select>` styled with existing tokens only (no new token, F-033
   AC-4). Not a product decision.
3. **No release doc for v0.8.** Gate 2's "update `docs/releases/v0.2.md` Input map" is unaffected.
4. D15 amendment text is already in `ROADMAP.md` and `CLAUDE.md` (checked); nothing to write there.

None of these needs the learner.

## Backlog
No item is tagged `→ F-035`. The three 2026-12-07 lines (backlog.md 41-43) are the spec's own "Out"
list and stay `(unassigned)`. Nothing to retag.

## 1. Summary
After this feature a "Search" button (and key `S`) on a text selection or a selected text highlight
(also on OCR-read pages) opens the reader's browser on an https search URL that main builds from four
fixed templates. A "Search site" select in Settings stores `searchSite` in `settings.json`. Main
validates sender, arguments, link-question state and a 1 s rate limit; logs never hold the text. One
shared text rule `normalizeLookupText` is added for F-036 to reuse.

## 2. Files
Create:
- `src/shared/lookup-text.ts` (+ `.test.ts`): `normalizeLookupText`, `hasSearchableChars`, `truncateCodePoints`.
- `src/shared/search-site.ts` (+ test via save-fields): `SearchSite` type, `SEARCH_SITES`, `DEFAULT_SEARCH_SITE`, `isSearchSite`, labels.
- `src/main/web-search/search-templates.ts` (+ `.test.ts`): the templates constant and `buildSearchUrl`. The only place a search URL is built.
- `src/main/web-search/rate-limit.ts` (+ `.test.ts`): pure limiter, time passed in.
- `src/main/web-search/web-search.ts` (+ `.test.ts`): `createWebSearch(deps)`; all checks, dependencies injected (openExternal, linkQuestionPending, settings read not needed, log, now).
- `src/main/ipc/web-search-ipc.ts`: registers `search:open`, sender check via `fromPage`.
- `src/renderer/src/features/web-search/` (named so it does not clash with F-014's `features/search`): `index.ts`, `run-web-search.ts` (+ `.test.ts`: calls preload, maps results to toast), `search-pill-button.tsx`, `selected-text.ts` (text of selection / selected row).
- `e2e/web-search.spec.ts`.

Change:
- `src/shared/ipc.ts`: channel `searchOpen: 'search:open'`, `Settings.searchSite?: SearchSite` (optional like `ocr`, so existing stubs still type-check; main always sends it), `SearchOpenResult`, `BookReaderApi.searchWeb`.
- `src/preload/index.ts`: `searchWeb: (text, site) => ipcRenderer.invoke(IpcChannel.searchOpen, text, site)`.
- `src/main/saved/app-files.ts`: `searchSiteField` (default `'google'`, `isValid: isSearchSite`), added to both field lists and `rendererFields` (test and production variants).
- `src/main/index.ts`: build `createWebSearch` (openExternal looked up on `shell` at call time, like F-028's, so the e2e stub works; `linkQuestion.isPending`), register the IPC.
- `src/renderer/src/stores/settings-store.ts`: `setSearchSite`, `searchSiteOf(settings)` (unknown -> google).
- `src/renderer/src/features/settings/settings-dialog.tsx`: "Search site" select plus note `Opens your web browser. Book Reader itself stays offline.`
- `src/renderer/src/lib/highlight-keys.ts`: new decision `'search'`; context gains optional `searchText?: string | null` (null for none or area).
- `src/renderer/src/features/highlights/use-highlight-input.ts`: handle `'search'` (calls `runWebSearch`; ignores `e.repeat`).
- `src/renderer/src/features/highlights/floating-buttons.tsx`: Search button in both pills (text selection pill after the swatches; selected-highlight pill after note, before Delete); pill room constants grow (300 -> 400, 440 -> 540); disabled with title `Nothing to search`; none for area selection or area highlight; works when read-only (it changes nothing saved).
- `e2e/helpers/links.ts`: reject option for the stub.
- `e2e/link-dialog-security.spec.ts`, `src/main/saved`/`saved-ipc` and `e2e/saved-files.spec.ts` expectations: additive lines only (see 8).
- Gate 2 docs (done by the reviewer/docs step, not now): `docs/releases/v0.2.md` `S` row; F-028 AC-3/AC-5 lines.

## 3. Interfaces
```ts
// src/shared/lookup-text.ts
export function normalizeLookupText(text: string): string   // remove U+00AD, \s+ -> ' ', trim; no case change
export function hasSearchableChars(text: string): boolean     // /[\p{L}\p{N}]/u on the normalized text
export function truncateCodePoints(text: string, max: number): { text: string; truncated: boolean }

// src/shared/search-site.ts
export type SearchSite = 'google' | 'duckduckgo' | 'bing' | 'wikipedia'
export const SEARCH_SITES: readonly SearchSite[]
export const DEFAULT_SEARCH_SITE: SearchSite = 'google'
export const isSearchSite: (v: unknown) => v is SearchSite
export const SEARCH_SITE_LABELS: Record<SearchSite, string>

// src/shared/ipc.ts
export type SearchOpenResult = 'opened' | 'truncated' | 'too-soon'
// BookReaderApi: searchWeb(text: string, site: SearchSite): Promise<SearchOpenResult>

// src/main/web-search/search-templates.ts
export const SEARCH_TEMPLATES: Record<SearchSite, { prefix: string; host: string }>
export const MAX_SENT_CODE_POINTS = 300
export function buildSearchUrl(site: SearchSite, normalized: string): { href: string; truncated: boolean } | null
  // truncates to 300 code points, encodeURIComponent, new URL(), null unless protocol 'https:' and host === template host

// src/main/web-search/rate-limit.ts
export interface RateLimiter { check(now: number): boolean; markOpened(now: number): void }
export function createRateLimiter(windowMs: number): RateLimiter

// src/main/web-search/web-search.ts
export interface WebSearchDeps {
  openExternal(url: string): Promise<void>
  linkQuestionPending(): boolean
  log(message: string): void
  now(): number
}
export interface WebSearch { open(args: readonly unknown[], fromMainPage: boolean): Promise<SearchOpenResult> }  // rejects on refusal

// src/renderer/src/lib/highlight-keys.ts
export type HighlightKeyDecision = ... | 'search' | ...
HighlightKeyContext.searchText?: string | null

// src/renderer/src/features/web-search/run-web-search.ts
export interface WebSearchRunnerDeps { searchWeb(text, site): Promise<SearchOpenResult>; site(): SearchSite; toast(tone, message): void }
export function createWebSearchRunner(deps): { run(text: string): Promise<void> }
```
Check order in `open` is exactly the spec's: sender, two arguments, string <= 10,000 (`.length`), site id, link
question not open, normalized not empty, rate limit, truncate + encode, parse + https + host, then
`shell.openExternal(url.href)`. Rejections log `[search] rejected (<field>: <reason>)` (the rate case
logs `[search] rejected (rate: too soon)` and resolves `'too-soon'`). Success logs
`[search] <site>: opened (<n> chars)` with `n` = code points sent. `markOpened` only after
`openExternal` was called. `openExternal` rejecting rejects the call (renderer toasts
`Couldn't open your browser. Nothing was searched.`). `'truncated'` toast:
`Searched for the first 300 characters only.`

## 4. Steps (each compiles)
1. Shared pieces: `lookup-text.ts`, `search-site.ts` + unit tests. (AC-5, AC-4)
2. Main logic: templates, rate limiter, `web-search.ts` + unit tests (injected deps). (AC-5, 6, 7)
3. Settings field: `ipc.ts` (type, channel, API), `app-files.ts` field, settings-store `setSearchSite`; fix the exact-object expectations in existing tests (section 8). Check: `npm test`. (AC-4)
4. Wire main: IPC handler, `index.ts`, preload. Check: typecheck. (AC-6)
5. Renderer runner + `selected-text.ts` (selection parts joined with one space as F-008 stores it; selected row's `text`). (AC-1, 2, 5)
6. Key rule in `highlight-keys.ts` + hook case. Check: unit test. (AC-3)
7. Pill buttons in `floating-buttons.tsx` (both pills, disabled state, room constants). (AC-1, 2, 3, 5)
8. Settings select + note in `settings-dialog.tsx`. (AC-4)
9. e2e helper reject option; write `web-search.spec.ts`; add the two `searchWeb` cases to `link-dialog-security.spec.ts`. Run owned specs. (all)

## 5. Tests (tester's list)
Unit (Vitest):
| Name | File | Asserts |
|---|---|---|
| `F035_AC5_normalizeLookupText` | `src/shared/lookup-text.test.ts` | soft hyphen removed (`infor`+U+00AD+`mation` -> `information`), whitespace/line break runs -> one space, trim, case kept, real hyphen kept; `hasSearchableChars` false for spaces/punctuation only |
| `F035_AC5_encodeAndCapAt300CodePoints` | `search-templates.test.ts` | table with `& # ? % "`, newline, non-Latin, emoji (surrogate pairs): value is exactly `encodeURIComponent(normalized)`; no second parameter, no fragment; 301 code points -> first 300 and `truncated` |
| `F035_AC7_everyTemplateKeepsHostPathParam` | same | all four sites x hostile texts (`https://evil.test`, `@evil`, `\\`, `%00`, `#x`, `&q=2`, `javascript:`): href protocol `https:`, host/path/param name equal the template |
| `F035_AC6_refusedCallsOpenNothing` | `web-search.test.ts` | table: non-string, empty after rule, 10,001 chars, unknown site, extra and missing argument, sender not main page: rejects, `openExternal` never called, one log line with field and reason, never the text; valid call while link question pending rejects |
| `F035_AC6_rateLimitTooSoon` | `rate-limit.test.ts` + `web-search.test.ts` | fake clock: second valid call < 1,000 ms later resolves `'too-soon'`, logs `[search] rejected (rate: too soon)`, no open; at 1,000 ms opens; a refused call or a rejected `openExternal`-less call does not start the window |
| `F035_AC7_openedLogHasNoText` | `web-search.test.ts` | log is `[search] google: opened (<n> chars)`, contains none of the text; only `url.href` passed to `openExternal` |
| `F035_AC1_openFailureRejects` | `web-search.test.ts` | `openExternal` rejects -> `open` rejects; the rate window is not started by a failed open |
| `F035_AC4_searchSiteFieldFallsBackToGoogle` | `src/main/saved/saved-fields.test.ts` or `app-files.test.ts` | missing, unknown (`'yahoo'`, 5) -> `'google'`; the four ids kept |
| `F035_AC3_searchKeyRules` | `src/renderer/src/lib/highlight-keys.test.ts` | `S`/`Shift+S` with `searchText` -> `'search'`; null text, text input focus, Ctrl/Alt/Meta, `modalOpen`, not enabled, `repeat` -> null; button focus -> `'search'`; works with `canChange` false |
| `F035_AC1_runnerToasts` | `run-web-search.test.ts` | `'opened'`/`'too-soon'` no toast; `'truncated'` -> truncation toast; rejection -> the "Couldn't open your browser" toast; sends the text it was given |

e2e (`e2e/web-search.spec.ts`, own spec; fixtures as spec):
| Name | Asserts |
|---|---|
| `F035_AC1_searchSelectionButtonAndKeyThenRejectToast` | `highlight-text.pdf`, 3 words: button click -> recorder has one `https://www.google.com/search?q=` URL, no dialog, view/selection/zoom unchanged, 0 blocked requests; wait 1,000 ms, `S` -> second URL; reject mode -> toast and nothing changed |
| `F035_AC2_searchSelectedHighlightAndOcrText` | selected highlight: pill button and `S` search its text, highlight still selected, `highlights.json` bytes unchanged; `ocr-text.pdf` recognized, text selection + `S` opens |
| `F035_AC3_nothingHappensCases` | no selection; focus in go-to and note editor (`s` typed); Ctrl/Alt held; settings open; link question open (`links.pdf`); area selection and area highlight (`scanned.pdf`) have no Search button and `S` does nothing; focus on a pill button and in the highlights panel: `S` searches. Recorder stays empty for the nothing cases |
| `F035_AC4_searchSiteSettingPersists` | choose DuckDuckGo, Bing, Wikipedia: URL prefixes; `searchSite` in `settings.json`; restart keeps it; unknown stored value shows and uses Google; `schemaVersion` 999 file: choice in memory only, file byte-identical |
| `F035_AC5_truncatedToastAndDisabledButton` | text over 300 code points: URL has 300, toast text; punctuation-only selection: button disabled with title `Nothing to search`, `S` does nothing |
| `F035_AC6_pageLinkViewAndDialogCalls` | from page script (`two-pages.pdf`): junk `searchWeb` args reject; call from the link-question view/another frame is refused (`links.pdf`); valid call while question open rejects; `openExternal(searchUrl)` still `'rejected'`; recorder empty |
| `F035_AC7_logHasNoSearchedText` | after a search, the log file has `[search] google: opened (n chars)` and none of the text |
Also in `e2e/link-dialog-security.spec.ts` (additive): `searchWeb` junk and valid-while-open cases, and `S` does nothing while the question is open (F-028 AC-3/AC-5 additions). `npm run check-ac -- F-035` must pass.

Owned e2e spec: `e2e/web-search.spec.ts`. Also run (they cover changed code): `e2e/link-dialog-security.spec.ts`, `e2e/link-dialog.spec.ts`, `e2e/settings.spec.ts`, `e2e/saved-files.spec.ts`, `e2e/text-highlighter.spec.ts`, `e2e/highlight-notes.spec.ts`, `e2e/area-highlighter.spec.ts`, `e2e/cross-page-highlights.spec.ts`, `e2e/ocr-text.spec.ts`, `e2e/look.spec.ts`.

## 6. Dependencies
None.

## 7. Risks and unknowns
- Pill width: the Search button widens both pills; the room constants must grow or the pill can run off the right edge (check in e2e with a selection at the right page edge only if cheap).
- `S` while a pill button has focus: `decideHighlightKey` already lets button focus through; confirm Space/Enter on the Search button do not also fire `S`.
- Link question open: main already drops keys (`before-input-event`), and `modalOpen` follows `link-dialog:state`; both are relied on for AC-3.
- Code-point vs `.length`: the 10,000 limit uses `.length`, the 300 cap uses code points (spec). Tests include surrogate pairs.
- Highlights panel focus: the key hook is window-wide, so `S` there works; verify the panel does not use `S` itself (checked: no row in the Input map).

## 8. Shared surfaces
- **`Settings` / `settings.json` gains `searchSite`.** Existing tests asserting the exact settings object, to be updated additively (`searchSite: 'google'`): `src/main/ipc/saved-ipc.test.ts` (lines asserting `data: { ... ocr: 'auto', look: 'classic' }`), `e2e/saved-files.spec.ts` (three `toEqual` lines, 31/37/48), `src/main/saved/app-files.test.ts` and `src/main/saved/saved-file.test.ts` if they list full objects, `src/renderer/src/stores/settings-store.test.ts` stays valid because the field is optional.
- **`BookReaderApi` / preload gain `searchWeb`.** `e2e/link-dialog-security.spec.ts` F028_AC3 sweep calls every preload function (now includes `searchWeb`; its `names > 10` check stays true); `src/main/ipc/saved-ipc-register.test.ts` or any test listing registered channels (Grep `IpcChannel` lists).
- **Settings panel gains a row.** `e2e/settings.spec.ts` (layout/focus order tests), `e2e/look.spec.ts` (token set must not change: no new token).
- **Pills and the input map.** `e2e/text-highlighter.spec.ts`, `e2e/highlight-notes.spec.ts`, `e2e/highlight-colors.spec.ts`, `e2e/area-highlighter.spec.ts` (pill contents/order, tab order); `src/renderer/src/lib/highlight-keys.test.ts` (new optional context field, existing cases unchanged).
- **`e2e/helpers/links.ts` stub gets a reject option**: existing callers (`links.spec.ts`, `link-dialog*.spec.ts`, `links-security.spec.ts`) pass no option and keep recording only.
- Test hook `window.__bookReaderTest` and main's test hooks: unchanged. Session behaviour: unchanged.
