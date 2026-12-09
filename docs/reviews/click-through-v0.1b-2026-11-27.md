# Click-through v0.1b Read comfortably, 2026-11-27 (Fable)
Build: `out/` as given (Book Reader 0.4.0), quiet windows, 1280 x 800, busy machine (speed not judged).
Walks: `.advisor/walks/10-ct-v01b-zoom-links.walk.ts`, `11-ct-v01b-settings.walk.ts`. Notes: `.advisor/logs/10-ct.log`, `11-ct.log`.

| Check | Result | Evidence |
|---|---|---|
| F-006 Zoom | pass, except the touchpad part: needs the learner | `.advisor/shots/10-ct-01` to `10-ct-06` |
| F-022 Settings | pass | `.advisor/shots/11-ct-01` to `11-ct-03` |
| F-025 Links | **FAIL** (internal link); web link part passes | `.advisor/shots/11-ct-04-section-link-hover.png`, `10-ct-09-web-link.png` |
| Decision: 400% memory | left for the learner | `.advisor/shots/10-ct-06-zoom-max.png` |

## What I saw
- **F-006.** − / + step 33, 50, 58 (fit), 67 ... 400%, where + greys out. Ctrl+= / Ctrl+− / Ctrl+0 do the same and
  Ctrl+0 returns to the fit. Ctrl + wheel changed the page zoom only (window zoom factor stayed 1, toolbar the same
  size). Fit width (66%) scrolls with the wheel. A page turn at 125% drew the new page; a screenshot taken right
  after the click already showed it, so I never saw the stretched old page. Text at 300% and 400% looks sharp.
- **F-006 touchpad (simulated wheel events, not a real touchpad).** 10 small events (120 px) turned one spread;
  25 small events (300 px in about 0.3 s) turned two; 12 events of 6 px (72 px) turned none. One 300 px wheel notch
  turns one spread. The learner should try a real two-finger swipe: a long one may skip a spread.
- **F-022.** Ctrl+, and the Settings button both open the dialog. Sepia + Fit width + Right to left: the next opened
  book (DeepWork) came up sepia, fit width, right to left. With the default back on Left to right, `rtl.pdf` still
  opened right to left by itself, and the next ordinary book opened left to right, fit spread, light.
- **Web link.** `links.pdf`: the app asked "Open in your browser?" with the address and Open / Cancel (Cancel is the
  default); one answer opened the address, the other opened nothing.
- **Kit note (not an app fault).** `answerLinkQuestion` looks inverted: `'cancel'` recorded the address as opened,
  `'open'` recorded nothing. Nothing real opened either way.

## Failure: F-025 the "section 9.5" link in java precisely does nothing
- **Repro:** open `java precisely.pdf` → Ctrl+F, type `section 9.5`, Enter (1 of 1, pages 30–31) → Escape → point at
  the blue underlined "section 9.5" on page 31 (section 9.9, end of the "default constructor" sentence) → click.
- **Saw:** the pointer stays a text cursor, the click does nothing, the page stays 30–31. The spread has no link at
  all (also not "section 9.7", "example 19", "chapter 14"), with search open or closed, after waiting 5 s. Links in
  `links.pdf` work in the same build, so it is this book's kind of link that is not picked up.
- **Done when:** in `java precisely.pdf`, clicking the blue "section 9.5" on page 31 moves the reader to the page
  where section 9.5 starts, and the pointer shows a hand over it. If this book has no real links there (only blue
  text), the check line is wrong and should name a book and link that exist.
