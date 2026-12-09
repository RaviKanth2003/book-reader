# Spec review: F-032 tiled rendering above fit (35d6624)

One pass. Questions 1-6 in the spec are not repeated. Read: the spec, `fable-decisions-v04-memory.md`,
F-006 AC-2/AC-8, F-005 AC-4/5, F-020 text-layer parts, F-024 test hook.

**Verdict: needs changes before Gate 1.** Design is sound; ACs have gaps and one cross-spec conflict.

## Findings that need no decision (fix in the spec)

1. **Noise vs targets.** Working set varies about +/-40 MB between runs and samples. "Growth from spread
   100 to 300 is at most 50 MB" (AC-3) compares two single samples: unreliable. Define it as the
   median of samples 90-110 against the median of samples 280-300. Say that "every sample below 960"
   must hold in both runs (already in the test plan), and that S1/S2 pass rules use the same wording.
2. **Stale drawing on a page turn above fit is undefined.** F-006's stale copy (`drawImage` of the old
   canvas) now has two source canvases. State: the new spread's backdrop (about 2 MP, fast) is drawn
   first, the stale copy covers only until then, detail follows within 500 ms. Add this to AC-4 (a
   PageDown at 400% is a case the rAF sampler must cover) and to AC-2.
3. **Zoom is not debounced.** Only scrolling waits 100 ms. Held `+`/`-`, Ctrl+wheel or pan-drag would
   redraw detail and backdrop on every step. Debounce zoom and resize the same way; keep the backdrop at
   a scale that does not change with zoom (cap 2 MP, chosen from page size and dpr only), so zooming
   re-renders the detail canvas only.
4. **Device-pixel alignment.** Canvas is `round(region x dpr)` px but is placed at CSS `region.x`: a
   sub-pixel seam or softness against the backdrop and the text layer. Snap region x/y/width/height to
   multiples of 1/dpr and make `detailRegion` return snapped values (unit-tested); AC-5's 1 px bound
   depends on it.
5. **AC-5 misses the layers F-020 and F-014 add.** Add the OCR text layer's span box (F-020, scanned
   page, `mixed-scanned.pdf` once recognized) and a search mark (F-014, named in the intro but not in
   the AC's list of checks beyond "a search mark"). Require detail canvas `pointer-events: none` and
   below the text layer (selection, links, area-highlight drag).
6. **Test hook incomplete.** `pageDrawing(n)` has no value at or below fit and no way to assert "never
   placeholder" or backdrop coverage (AC-4 needs the backdrop box and a placeholder flag). Specify
   fit: `{ backdrop: null, detail: null }` plus the single canvas via `renderedPages()`; add
   `backdrop: { pixels, covers: Rect }` and `placeholder: boolean`. Test mode only (no CSP effect).
7. **Edge cases without an AC.** Rotated, mixed sizes, `broken-page.pdf`, a dpr change and "book
   closed mid-redraw" are listed but only the last-listed unit tests (AC-4) cover region math. Add one
   AC for cancellation (F-002 AC-7: no render finishes after release; no canvas left after close) and
   one for a render-failed page above fit.
8. **Unchanged-test claim is false for pixel checks.** AC-7 says F-002, F-006, F-024 tests pass
   unchanged, but F-006 AC-2 (canvas pixel width at dpr 1.5) and AC-8 (every canvas at most 16 MP
   and "min(round(css x dpr), cap)" wide, line 80) address "the canvas" above fit, and F-005 AC-4/5 read
   "the canvas's" filter: there are now two canvases, one of 2 MP. List these tests and how each is
   amended (query the detail canvas; filter checked on both). See decision A.
9. **Sequencing with F-020.** AC-6 edits `ocr.spec.ts` (`F019_AC4`) and F-020 builds now in
   `page-canvas.tsx`/`book-view.tsx`. Build starts only after F-020 merges (already stated); also state
   that Step 0 spikes use main after that merge, so S1/S2 numbers include the OCR layer.
10. **Spike S2 (b) "set in main before `ready`"** affects every test run, including the quiet window;
    require the switch behind the same stack.md entry and covered by a unit/e2e check of the flag
    string (Security section only lists review).
11. AC-1 has no margin (1024 MB from 2.3-2.6 GB, no baseline reading): use 960 like AC-2/3, or say why
    not. Given noise, 1024 would flap if S1 lands near 980.

## Findings that need a decision

A. **F-006 AC-8 / AC-2 amendment.** F-006 is a learner-owned spec. The detail canvas removes AC-8's
   16 MP softening (question 3 covers the idea, not the edit of F-006's wording and tests). Recommend:
   F-032 states "supersedes F-006 AC-8's canvas cap above fit for the visible part" and names the
   amended F-006/F-005 tests, instead of leaving them "unchanged".
B. **Gate statistic for memory ACs.** Recommend pass = max over both runs of the per-sample value is
   under the limit (as written), but a single over-limit sample of at most 20 MB in only one run is
   reported, not failed. Alternative: keep strict (flaky on this laptop given +/-40 MB).
