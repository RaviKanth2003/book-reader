# Spec review: F-020 Text features on scanned pages

## Round 1 — 2026-11-27
Scope: one pass on what changed since Gate 1 (2026-11-21): F-029 (cross-page highlights, merged), F-019 as built (cache, worker, memory, default Off), F-014 and F-027. The earlier parts of the spec were approved and are not re-reviewed, except where a change touches them.
Verdict: NEEDS CHANGES (1 blocker, 4 should, 2 nice)

### Gate 1 checklist (only the items the changes touch)
| Item | Result | Evidence |
|---|---|---|
| ACs cover every behavior in Scope | fail | Scope "F-008's selection, Highlight ... work on it unchanged" now includes F-029's pair, but no AC covers a selection across two pages |
| No contradiction with merged specs | fail | "Making highlights ... nothing new is stored" (lines 76-77) is incomplete after F-029; F-008 AC-3 ("two highlights are made") is replaced by F-029 AC-1 |
| Defaults and settings stated | fail | Spec never says what `ocr` is after F-020; the learner decided on 2026-11-27 "Off until F-020" |
| Test plan maps ACs to fixtures | pass with edits | `ocr-text.pdf` holds `highlight-text.pdf`'s page text (FIXTURES.md:140), so S3's two parts exist on pages 2 and 3 as pictures; `mixed-scanned.pdf` page 3 is only "Page 3" pixels |
| Memory and smoothness limits respected | should | F-020 adds search over OCR pages and a layer per shown page, with no AC or note on F-019's 1.2 GB / worker rules |
| Security (text only) | pass | AC-4 |

### Findings
1. **No AC for a selection across two pages** (blocker)
   - Where: Scope bullet 1; "Making highlights" (lines 76-77); AC-1; gap-report-v0.4 finding 4.
   - Problem: F-029 made a two-page selection one linked pair (`groupId`, two items, one panel row, one Undo). F-020's text layers are the new source of text on pages n and n+1, in three combinations that F-029's tests never exercise: OCR + OCR, text page + OCR page, OCR page + text page. The builder would have to guess whether the selection spans two separate layers, whether `H` yields the pair, and what the "first part / second part" text is. Without an AC the tester writes no test.
   - Suggested change: add AC-5 (spec stays at 5 ACs):
     "AC-5: Given `ocr-text.pdf` recognized, showing [2, 3], when I select S3 across pages 2 and 3 (it runs from page 2 onto page 3 in `highlight-text.pdf`) and press `H`, in both reading directions, then the file holds two `kind: 'text'` items on pages 2 and 3 with the same `groupId` (F-029 AC-1), the two texts joined with one space are within a character error rate of 2% of S3, the panel shows one row "Pages 2–3", and one Undo after Delete restores both. Given `mixed-scanned.pdf` showing [2, 3] with page 3 recognized, when I select from the last line of text page 2 into the word "Page" on page 3 and press `H`, then the same holds (text layer + OCR layer). Given page 3 not yet recognized, the same drag selects only page 2's text and makes one single highlight (no `groupId`)."
     Test plan row: AC-5 | e2e (both directions; read the file; `panelRows()`; the mixed case; the not-yet-recognized case) + unit (selection split per layer, reusing F-008's function) | ocr-text.pdf, mixed-scanned.pdf. The planner confirms with a spike check that S3's second part is on page 3 of `ocr-text.pdf`; if not, the test uses the last line of S2 and the first line of page 3.

2. **"Nothing new is stored" is out of date** (should)
   - Where: Data and interfaces, "Making highlights".
   - Problem: it reads as if every highlight is one item. After F-029 a two-page selection stores two items with a `groupId`, written by main's pair `add`.
   - Suggested change: replace with "unchanged F-008 action, including F-029's rule: a selection across two pages is one linked pair (`groupId` written only by main). The text of each part comes from the selected spans in line order with F-008's whitespace rule; the OCR layer adds no stored key. The OCR layer's container must be in the same DOM position as a text layer would be, so a selection across pages follows page order in both reading directions." Also add to Scope bullet 1 "and F-029's linked pairs".

3. **Layer DOM order and rebuild can break a cross-page selection** (should)
   - Where: "OCR text layer" (rebuilt on zoom, resize and `onOcrPage`); AC-2 "layer appears ... without a page turn".
   - Problem: page 3's result can arrive after page 2's. If the new container is appended at the end of the spread it lands after page 2's layer in the DOM even in a right-to-left spread, so a native selection across the pair runs in the wrong order. Also, rebuilding "when `onOcrPage` reports the page" must not rebuild the other page's layer, or an existing selection (and a pending `H`) on that page collapses.
   - Suggested change: add one sentence to the layer description: "a layer is inserted in its page's slot (the same order F-008's layers have in each direction) and only the arriving page's layer is rebuilt; a selection on the other page is kept." Add to AC-5 (or AC-2) one check: select on page 2, deliver page 3's result with `holdOcr` released, the selection on page 2 is still there.

4. **The default of `ocr` after F-020 is not stated** (should; needs the learner)
   - Where: not in the spec; backlog line 126 (learner decided 2026-11-27: default Off until F-020); `docs/releases/v0.5.md:50` table says `'auto'`; `src/main/saved/app-files.ts:59` is `'auto'` today (the fast-lane change to Off is pending).
   - Problem: the Off default exists only because search and selection don't work on read pages yet. When F-020 merges the reason is gone, and the spec does not say whether the default returns to `auto`. Also, F-023's rule: a field with no stored value reads as the default, so changing the default silently changes behaviour for everyone who never chose; someone who did choose Off keeps it only if the value was written. Without a statement the builder keeps Off and the feature is invisible for a new reader (F-020 AC-3's "off" note would show for every scanned book).
   - Suggested change (learner chooses): (a) F-020 changes the default back to `'auto'` as part of its merge (my recommendation; an explicit "Off" saved in settings is kept; one unit test on the field default); or (b) keep Off and make the "off" notes the first thing a new reader sees. Add to Scope: "The `ocr` default becomes `'auto'` again (F-019 default, learner 2026-11-27: Off only until F-020)" and to the release doc's setting table and "Earlier specs" lines. Also say in the Test plan that every F-020 e2e test that needs recognition seeds `ocr: 'auto'` itself, since F-019's tests and the pending Off default now do the same.

5. **Search over OCR pages and the 1.2 GB / worker rules** (should)
   - Where: "Search (F-014's runner)"; F-019 AC-4 and "Renderer API for F-020"; F-019 plan "Memory decision".
   - Problem: F-019 keeps in memory only pages in F-024's render window plus the latest 10 and ends the worker while the reader pages actively. F-020's search calls `getOcrPage` for every scanned page (up to hundreds) one at a time; if each call fills the "latest 10" it evicts the shown pages' words (the layer then rebuilds from disk), and nothing says the search reads from disk without growing memory. F-014 AC-4 measured text extraction at 1 GB without OCR; the 1.2 GB limit covers only OCR running.
   - Suggested change: add to "Search": "search calls `getOcrPage` with a read-only option (or a separate `readOcrPage`) that doesn't fill the in-memory cache; it keeps only plain strings per page, as F-014 does." Add one unit check (search over 30 pages leaves the cache holding at most the window's pages) and one line in AC-3: a search over `ocr-text.pdf` doesn't start the OCR worker (`ocrState().workerAlive` stays false when `ocr` is `off`; with `auto` search never triggers recognition). The 1.2 GB limit stays F-019's; say "F-020 adds no memory limit of its own; the layer is one span per word of the shown pages".

6. **F-014 notes: wording under the Off default and the scanned-only case** (nice)
   - Where: AC-3 sentences.
   - Problem: "weren't searched because reading text on scanned pages is off." gives no way out, unlike the scanned-only sentence that names the Settings row.
   - Suggested change: "... is off. Turn it on in Settings." for both the plural and singular forms (still one `searchNote` table).

7. **F-027 and F-014 reliance** (nice, no change needed)
   - F-020 does not use F-027's titles. Panel rows and exports come from F-029/F-017 unchanged, so the F-029 row in AC-5 needs no title check. F-014's runner interface (`getPageText`, items `{ str, hasEOL }`, `searchNote`, `scannedSkipped`) is as F-020 describes it. Note the release doc line 168-171 already lists F-014's changed notes; add "F-029" to the "Earlier specs these features change" list for F-008 AC-3, so a planner doesn't read both as current.

### Learner decision versus main-session wording
- **Needs the learner:** finding 1's new AC-5 (a spec change; the gap report says the learner re-approves, and `status: ready` was set before the change); finding 4 (default `auto` again, how an existing choice is treated).
- **Main session can apply (no decision):** findings 2, 3, 5 (it states what F-019 and F-029 already require; the read-only call is a planner detail), 6, 7.

### Resolved (2026-11-27, learner)
Findings 1 to 6 applied in `docs/features/F-020-text-on-ocr-pages.md` (AC-5 added; default back to
`'auto'` with F-020, a saved Off kept, e2e tests seed `ocr: 'auto'`); `docs/releases/v0.5.md:50`
updated. Finding 7 skipped for now: add F-029 to the "Earlier specs these features change" list of
`docs/releases/v0.4.md` (F-008 AC-3). Status set to ready by the learner.

### Fixed since the previous round
- First round: none to compare.
