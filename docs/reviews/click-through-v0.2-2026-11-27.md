# Click-through v0.2 Highlight, 2026-11-27 (Fable)
Build: `out/` as given (Book Reader 0.4.0), quiet windows, 1280 x 800, busy machine (speed not judged).
Walks: `.advisor/walks/12-ct-v02-highlighters.walk.ts`, `13-ct-v02-panel.walk.ts`. Notes: `.advisor/logs/12-ct.log`, `13-ct.log`.
Books: `highlight-text.pdf` and `scanned.pdf` (generated test files).

| Check | Result | Evidence |
|---|---|---|
| F-008 Text highlighter | pass | `.advisor/shots/12-ct-01` to `12-ct-04` |
| F-009 Area highlighter | pass | `.advisor/shots/12-ct-05` to `12-ct-08` |
| F-010 Highlights panel | pass; the real Windows "reduce motion" switch is left for the learner | `.advisor/shots/13-ct-01` to `13-ct-04` |

No failures, so no new fast-lane items.

## What I saw
- **F-008.** A selection made a highlight with H and with the Highlight button. Each box runs from above the tall
  letters to below the descenders; on a two-line sentence the two boxes touch with no gap. The highlights stayed on
  the words at 125%, in Sepia and Dark, and after closing and reopening the app (2 before, 2 after). Click a highlight
  → colours, Add note, Delete; the Delete key removed it and showed "Highlight deleted. Undo"; Undo after about 5 s
  brought it back. Ctrl+C on a selection across three highlights copied "The quick brown fox jumps over the lazy dog
  quietly" and made no highlight.
- **F-009.** Over the scanned page the pointer is a crosshair (an arrow on the background). A drag drew a dashed box
  with the Highlight pill; H made one area highlight, the button a second. A click selected the first (outline,
  colours, Delete); Delete → Undo gave 2 again. Both stayed in place at 110%, in Sepia and Dark, and after a restart.
- **F-010.** The Highlights button and Ctrl+Shift+H open a 320 px panel on the right and close it. Its content slides
  in and out over 200 ms; with reduced motion it appears and goes at once. Light, Sepia and Dark each look designed.
  A row gets a tint and its Trash button on hover, and a tint, a focus ring and the Trash button on keyboard focus.
  From page 1 a "Page 3" row went to page 3 and selected the highlight; at 125% a row for the bottom of page 2
  scrolled it into view. Trash: 11 → 10 with an Undo message, Undo → 11. Escape first deselected, then closed the
  panel. Two wheel notches over the panel scrolled the list to its end and the page stayed 2; one notch over the book
  turned the page. At 640 x 480 the toolbar is one 48 px row, panel open or closed, nothing cut off.

## Notes (not failures)
- **Reduce motion** was switched inside the app's page, not in Windows Settings. The learner may confirm it once with
  the real switch (Settings → Accessibility → Visual effects → Animation effects).
- **Zoomed jump:** the highlight lands at the very bottom edge, so its colour and Delete bar is cut off below the
  window (`13-ct-03-panel-dark-jump-zoomed.png`). The reader has to scroll to use it.
- **Already known (ADV-08, backlog):** the bright Windows scrollbars also show on the panel's list in Dark.
- **640 px:** the toolbar has no theme buttons at this width (theme is still in Settings), and with the panel open
  the page shrinks to 19% (`13-ct-04-640-panel-open.png`); ADV-07 in the backlog covers small windows.
- **How I walked it:** two tries were needed for the area and copy checks and for the slide measurement; each first
  try was my walk's mistake (wrong page position, a slide measure that looked at the wrong element).
- **Kit:** `answerLinkQuestion` was not needed here. Inside `app.evaluate`, `clipboard.availableFormats` and
  `clipboard.readImage` are "not a function", so the kit has no way to check a copy; I read the clipboard with
  PowerShell instead and put the learner's clipboard text back afterwards. A kit helper `copied()` would help.
