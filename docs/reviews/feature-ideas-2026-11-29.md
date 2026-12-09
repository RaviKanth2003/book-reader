# Feature ideas 2026-11-29

Asked by the learner: "Ask Fable if it can come up with new features. This is not necessary, but only
scope we can add." These are ideas to pick from. Nothing here is decided, scheduled or built.

Read for this: `docs/product-spec.md`, `ROADMAP.md` (D1-D20, releases), the feature and "Out" lines of
`docs/backlog.md`, the Out lists of the F-003, F-004, F-005, F-012, F-019 and F-024 specs, and
`docs/reviews/advice-2026-11-28-v04-gate.md`. No code was read, so every size is an estimate from the
specs; a planner must confirm it.

Every idea keeps the hard rules: no network, free and open-source only, Windows desktop. Sizes: S = one
fast-lane item or a small spec, M = one normal feature, L = a feature with a spike first. "v0.6" means
"small and safe enough to follow F-032 directly"; "later" means it should wait for a release of its own.

## Ideas, best first

### 1. Page scrubber with chapter and highlight marks
- **Problem:** in a 1,300-page book I can't see where I am, how far the next chapter is, or where my
  highlights sit (product spec §1: "I lose the feeling of where I am in the book").
- **What it does:** a thin bar along the bottom of the reading area that appears on hover (Principle 2).
  It shows the whole book as one line: my position, a tick per top-level chapter, a small dot where
  highlights are. Hovering shows "Chapter name · page label"; a click or drag jumps there.
- **Size / tier:** M, ordinary.
- **Risk:** low for memory (no page is drawn; it uses page count, outline and highlight pages already
  loaded). Dragging must jump once on release, not on every pixel, or it triggers the fast-paging
  memory known limit.
- **Touches:** F-004 (navigation, input map), F-013 (outline), F-010 (highlight pages), F-024/F-032
  (jump cost).
- **New dependency:** no.
- **Fits:** v0.6. Works better once "Back after a jump" (parked list) exists, because a wrong click is
  then one key to undo.

### 2. Facing-pages shift for a book
- **Problem:** some PDFs have no cover page or an extra blank page, so every spread shows the wrong two
  pages together: a figure that spans two printed pages is split across two spreads.
- **What it does:** a per-book switch "Shift pages by one" that pairs 1-2, 3-4 instead of cover alone
  then 2-3, 4-5. Remembered with the book, like the reading direction.
- **Size / tier:** S, ordinary (the pairing is a pure function in `lib/`; both directions must be tested).
- **Risk:** low. It adds an input to D17's spread rules, so D17 gets a new line: the learner's decision.
  Wide pages still stand alone and restart pairing, which can undo the shift mid-book; the spec must say
  what happens then.
- **Touches:** F-003 (spread rules, D17), F-021 (per-book setting and its saved file), F-029
  (cross-page highlights are pairs of consecutive pages, so they keep working, but a pair may now sit on
  two spreads).
- **New dependency:** no. A new field with a default: no `schemaVersion` bump.
- **Fits:** v0.6.

### 3. Page number offset for books without labels
- **Problem:** many scanned books have no page labels, so the index says "see page 212" but PDF page 212
  is printed page 196. Go-to-page, the indicator and the Markdown export all show the wrong number.
- **What it does:** on any page, "This page is printed page __". The app stores one offset for the book
  and from then on shows and accepts printed numbers, the same way real labels work today (D19: label
  first, then page number).
- **Size / tier:** S to M, ordinary.
- **Risk:** low. Reading position stays a PDF page index (D16); the offset is display and input only.
  The trap is a book that already has labels: offer it only when the PDF has none.
- **Touches:** F-004 (go to page, indicator, D19), F-010 and F-017 (page shown in the panel and the
  export), F-014 (page shown for results), the per-book saved file.
- **New dependency:** no.
- **Fits:** v0.6.

### 4. Chapter progress in the page indicator
- **Problem:** "xii (12 of 340)" tells me the book position, not whether I can finish the chapter tonight.
- **What it does:** when the book has an outline, the indicator adds the current chapter and what is
  left: "Chapter 4 · 9 pages left". No outline: unchanged.
- **Size / tier:** S, simple.
- **Risk:** very low. The current-chapter lookup already exists for the Contents panel's current row.
  Toolbar width at 640 px is the only real constraint (ui-design skill).
- **Touches:** F-004 (indicator), F-013 (outline).
- **New dependency:** no.
- **Fits:** v0.6. It can be built as part of idea 1.

### 5. Next and previous highlight keys
- **Problem:** revising a book means walking my highlights in order; today each one needs the panel open
  and a click.
- **What it does:** two keys jump to the next or previous highlight from the current page and select it,
  so `N` (note) and the colour keys act on it at once. At the last one a toast says so; no wrap-around.
- **Size / tier:** S, simple.
- **Risk:** very low. Needs two free keys in the input map (F-004 table) and must do nothing while a
  note editor, the search box or the link question has the keys.
- **Touches:** F-004 (input map), F-010 (the ordered list), F-016 (selection after the jump, as fixed
  for ADV-25), F-029 (a pair counts once).
- **New dependency:** no.
- **Fits:** v0.6.

### 6. Link peek
- **Problem:** technical books say "see Figure 9.5" or carry footnote links; following one throws me to
  another page and I lose my place.
- **What it does:** hovering an internal link for a moment (or `Alt` + click) shows a small preview of
  the target page near the link. Moving away closes it; a normal click still jumps. Web links are
  untouched (D15).
- **Size / tier:** M, ordinary.
- **Risk:** medium-low. One extra small page render outside the render window (F-024): it must be
  cancelled on page turn, drawn at a capped size and released on close, and it needs a memory check at
  200%. Only helps books that have link annotations (`java precisely.pdf` page 31 has none, see
  batch-7).
- **Touches:** F-025 (links), F-002/F-024 (rendering and cleanup), F-005 (the preview follows the theme).
- **New dependency:** no.
- **Fits:** later. "Back after a jump" (parked) solves the same problem more cheaply; build that first
  and see whether this is still wanted.

### 7. Notebook: highlights and notes from every book in one place
- **Problem:** I remember writing a note but not in which book. Highlights can only be seen with their
  book open.
- **What it does:** a "Notebook" view next to the Library: all highlights and notes grouped by book,
  newest first, with a filter box over highlight text and notes. A click opens the book at that
  highlight.
- **Size / tier:** M, ordinary.
- **Risk:** medium-low. It is the first query across books, which D5 accepted not having. Main reads
  every highlights file read-only (peek, as the Library scan does since batch-11) and must never keep a
  damaged file aside just because the reader was browsing. Up to thousands of rows: the list must be
  windowed. Area highlights have no text to show.
- **Touches:** F-007 (highlight files), F-010 (row look), F-011 (Library screen), F-027 (titles), F-030
  (orphaned data: show or hide?), D5.
- **New dependency:** no.
- **Fits:** later (own release, with "Export highlights of all books at once" from the parked list).

### 8. OCR in more languages, chosen per book
- **Problem:** OCR reads English only. A scanned book in another language, including the right-to-left
  books the reader already supports, gets wrong text, so search and text highlighting fail on it.
- **What it does:** a per-book "Language of this book" choice from a short bundled list. Pages already
  read in another language are read again in the background.
- **Size / tier:** M, ordinary (spike first for one right-to-left language with F-020's text layer).
- **Risk:** medium. Each language adds 2 to 15 MB to the package; a second language's cache must not
  mix with the first (the cache file already records `lang`). Right-to-left OCR text in F-020's layer
  is untested ground. Memory: one worker with one language at a time, as today.
- **Touches:** F-019 (engine, cache; this is an Out line of its spec, not in the backlog), F-020 (text
  layer, search), F-021 (per-book setting), F-018 (package size).
- **New dependency:** yes, data only: `@tesseract.js-data/<lang>` packages (same family and licences as
  the English one), pinned exactly.
- **Fits:** later. Worth it only if the learner owns scanned books that aren't English.

### 9. Turn a page by hand
- **Problem:** a scan has a sideways table or a page scanned upside down and the PDF doesn't say so.
  Principle 6 promises pages aren't "rotated the wrong way", but the app can only follow the file.
- **What it does:** "Turn this page" (90° steps) for the page shown, remembered per book and page.
- **Size / tier:** M, ordinary.
- **Risk:** medium. Highlights are stored in PDF coordinates, so they must turn with the page; OCR
  results and F-032's tiles also depend on the turn. A turned page can become wide and so change the
  spread pairing (D17). Many code paths for a rare need.
- **Touches:** F-002 (rotation math), F-003 (pairing), F-008/F-009 (highlight positions), F-019/F-020
  (F-020 already handles turn 90/270 text), F-032.
- **New dependency:** no.
- **Fits:** later.

### 10. Evening theme by the clock
- **Problem:** the vision says "a reading theme that suits the time of day", but I switch by hand every
  evening.
- **What it does:** an optional setting: "Use Dark (or Sepia) from 20:00 to 07:00". A manual change
  during that time wins until the next boundary.
- **Size / tier:** S, simple.
- **Risk:** very low. One timer in the renderer; the theme change mid-page is the same as a manual one.
- **Touches:** F-005 (theme field), F-022 (settings screen).
- **New dependency:** no.
- **Fits:** v0.6. Close to the parked "follow the Windows light/dark setting"; pick one of the two,
  not both.

### 11. Shelves and reading status in the Library
- **Problem:** with a few hundred PDFs the Library is one long wall of covers; I can't separate "reading
  now", "finished" and "reference".
- **What it does:** each book gets a status (To read, Reading, Finished; Reading and Finished set
  themselves from progress) and optional shelves I name. The Library can show one status or shelf.
- **Size / tier:** M, ordinary.
- **Risk:** low for stability; some for lean-ness: it is library management, not reading. Shelves are
  keyed by book identity (D4), so Relocate (F-030) and Backup (F-031) must carry them.
- **Touches:** F-011 (Library), F-012 (progress), F-030, F-031.
- **New dependency:** no.
- **Fits:** later, together with the parked "Library: sorting, filtering or searching".

### 12. Offline dictionary lookup
- **Problem:** I meet an unknown word and have to leave the book to look it up.
- **What it does:** select one word, press a key: a small card shows its definition from a dictionary
  bundled with the app. No network, ever.
- **Size / tier:** L, hard (data preparation and lookup of word forms are the work, not the UI).
- **Risk:** medium. The data adds tens of MB to the package and must be loaded lazily in main, never
  into the renderer, or it costs memory in every session. English only. A licence check is needed
  before anything is added.
- **Touches:** F-008 (selection actions; the parked "any other action on a selection" line), F-018
  (package size).
- **New dependency:** yes: a free dictionary data set (for example WordNet; licence to be checked in
  `docs/stack.md` first).
- **Fits:** later, and only if the learner misses it while reading.

## Best of the parked list

Already in `docs/backlog.md`; listed here because they beat most of the new ideas above.

1. **"Back" after a jump** (2026-11-21): one shared jump history for links, Contents, search and go-to.
   Cheap, and it makes every jump (and ideas 1, 5 and 6) safe to use.
2. **Bookmarks** (2026-11-20): the most expected missing feature of a reader; the highlight data model
   and panel are a ready pattern for it.
3. **Search: a list of all results with snippets** (2026-11-22): in a long book, stepping through 140
   matches one by one is the slowest part of finding something.
4. **Fullscreen / distraction-free mode** (2026-11-20): Principle 2 still has no feature of its own.
5. **Highlights panel: group by chapter, filter by colour** (2026-11-22, 2026-11-27): turns a long flat
   list into study notes; the outline needed for it exists since F-013.

## Don't build

| Idea | Why not |
|---|---|
| Trim white margins so the text is bigger | Principle 6: every page is shown whole, not cropped. Fit width and zoom already serve this, and F-032 just made zoom affordable. It would also touch highlight positions and tiles |
| A pinned reference page or split view (keep a figure visible while reading on) | Product spec §6 rules out split view; it is a second render window, against the memory limits v0.6 exists to retire. Link peek (idea 6) is the small form |
| Summaries, "ask the book", smart search | Needs a network service (hard rule 1) or a bundled model of several GB (not lean, memory far over 1 GB) |
| Translation, read aloud | Product spec §6, Out of scope |
| Online dictionary or "look up on the web" | The app never makes a network call; idea 12 is the offline form |
| Sync through a OneDrive or Dropbox folder | Cloud by another door (D1), and two PCs writing the same JSON files breaks "a highlight is never lost". Backup and restore (F-031) is the safe form |
| Writing highlights into the PDF file | Product spec §6; it changes the file size and fingerprint that book identity (D4) rests on |
| Tabs or two books side by side | D11: one book at a time; memory |
| EPUB or other formats | Product spec §6; a second render pipeline |
| Reading streaks, goals, daily statistics | Not calm: it turns reading into a score. The parked "last read" line on Recent cards is the quiet form |
| Freehand pen drawing on pages | A new data kind, pointer handling and export for something the area highlighter and notes mostly cover |
| A page-image cache on disk for instant revisits | Parked already (F-024 Out); gigabytes of disk for a book, and stale images after a theme or zoom change. F-024's prefetch covers the normal case |

## Recommended top 3

1. **Page scrubber with chapter and highlight marks** (idea 1, with idea 4 inside it): answers the first
   problem in the product spec, "where am I in the book", with no new memory cost.
2. **Facing-pages shift** (idea 2): small, and for the books it affects it fixes the app's main promise,
   that the spread looks like the open book.
3. **Page number offset** (idea 3): small, and it makes go-to-page, the indicator and the export right
   for scanned books, which are the books OCR was just built for.

If only parked items are picked instead: "Back" after a jump, then Bookmarks.
