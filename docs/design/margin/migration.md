# Margin: the migration (builder, round 1)

Read, not run. **(g)** = guess. Paths are under `src/renderer/src/`, `f/` = `features/`.

**Safe at every step:** Settings > Look gets a third choice, `Margin (preview)`; `look` is already a saved, checked setting (`src/shared/themes.ts`). Classic stays the default until feature 9. Each step must look finished inside the preview too. Price: two layouts to maintain until 9, and features built only for Margin are invisible in Classic until then.

## New features: 9

| # | Feature: what you see | Main files | Size | Needs | Tests changed |
|---|---|---|---|---|---|
| 1 | **Look**: colours, font, square corners on today's layout | `styles.css`, `themes.ts`, `f/settings/settings-dialog.tsx`, `link-dialog/`, new font package (not installed) | M | F-052 | look, themes, link-dialog, `look-palette.test.ts` |
| 2 | **Bottom bar**: arrows, Back, chapter, coloured ticks, page numbers; always shown | `f/navigation/*`, `lib/scrubber.ts` (marks carry no colour today), `f/book-spread/book-view.tsx` | M | 1 | scrubber, navigation, back-after-jump, book-spread, zoom, bookmarks |
| 3 | **View menu**: zoom, theme, direction, page shift in one place | `app.tsx`, `f/zoom/zoom-control.tsx`, `f/themes/theme-control.tsx`, `f/book-spread/direction-toggle.tsx` | S | 1, F-042 | zoom, themes, evening-theme, direction-per-book |
| 4 | **Rail**: toolbar gone, title in the bar, panels on the left, Notebook its own screen | `app.tsx`, `f/open-book/toolbar.tsx`, every toolbar button, all side panels (each has its own right-dock classes), `f/library/library-view.tsx` | L | 2, 3, F-049, F-051 | contents-panel, highlights-panel, bookmarks, search, settings, library-open, notebook |
| 5 | **Book record**: pick a book, see cover, page, highlights, Continue, Relocate | `f/library/*`, `src/main/notebook/` (one-book read), `src/shared/ipc.ts` | M | 4 | library-open, recent, relocate, library-security |
| 6 | **Margin slips**: highlights and notes beside their lines | `book-view.tsx`, `lib/spread-layout.ts`, `f/highlights/*`, new `lib/margin-slips.ts` | L | 2, 4, F-044 | cross-page-highlights, highlight-keys, smooth-paging, zoom |
| 7 | **Write in the slip** | `f/highlights/note-editor.tsx`, `floating-buttons.tsx` | M | 6 | highlight-notes, highlight-colors, ocr-text |
| 8 | **Spines**: rows instead of the cover grid | `f/library/library-view.tsx`, `library-card.tsx`, `recent-*.tsx`, `folder-pills.tsx` | M | 5, F-056 | library, library-covers, recent, book-titles, look |
| 9 | **Switch**: Margin for everyone, old looks and code removed | toolbar, page pill, card grid, `components/art/`, `styles.css`, `e2e/helpers/launch.ts` | L | all | the whole suite of 76 spec files starts in the new look; I expect 20 to 30 to need edits (g) |

Features 2 to 8 also each add a Margin spec file.

## What the code says
- **Bar (2):** the arrows take 160 px of width today (`book-view.tsx`: `left-20 right-20`). Moving them into the bar gives that back. With a 2:3 page at 1280 x 800, a page grows from 437 to 469 px.
- **Margins open (6):** the same page is **404 px, not the agreed 432**: `SPREAD_LAYOUT` keeps 24 px edges and an 8 px gutter. 432 needs both at zero.
- **One-page rule (6):** open margins leave 864 px, and below 900 the app shows one page (`lib/spreads.ts`). The rule must measure the width before the margins, or opening them loses the second page.
- **Only on spreads with highlights (6):** at 1280 x 800, pages jump between 469 and 404 px while turning. By the same formula nothing changes at 1536 x 864 or 1920 x 1080.
- **Advisor's 1,220 px limit:** content 1280 wide leaves 1,224; a 1280 px window with borders falls below (g). Use 1,200.
- **`M`** is free in the renderer's key handling; `N` is taken.
- **Spines (8):** page counts reach the Library only for Recent, at most 12 books. F-056 must add page and page count to the scan. Titles are read as a side effect of making covers (`library-card.tsx`), so spines must request them separately.
- **Contents in the record:** needs a closed PDF read and opened. That is M, not S: leave it out.
- **Settings as a screen:** not counted. The dialog gets the look from 1; a screen is one more S.

## Planned work
| Feature | Advice |
|---|---|
| F-048, F-051, F-055 | Build as planned; they get the look for free |
| F-042 | Build as planned; 3 moves its toggle |
| F-049 | **Change first:** search field and results in one panel, in every look. Needs a spec change |
| F-044, F-046 | As planned, each alone; before 6, so slips follow turned pages |
| F-041 | **Wait for 4**, build for Margin only: it hides exactly the bars that 2 and 4 replace |
| F-056 | **Wait for 5**: status tabs, and the status button in the record |
| F-057 | **Wait for 8**: shelves as rows, chips in the record |
| F-034 | Drop, if the Japanese look is retired |

## Order, two teams
| Step | Team A | Team B |
|---|---|---|
| 1 | 1 Look (after F-052 merges) | F-048 |
| 2 | F-042 | F-049 |
| 3 | 2 Bar | F-051 |
| 4 | 3 View menu | F-055 |
| 5 | 4 Rail, alone | |
| 6 | F-041 | 5 Record |
| 7 | F-044, alone | |
| 8 | F-046, alone | |
| 9 | 6 Slips | F-056 |
| 10 | 7 Write in the slip | 8 Spines |
| 11 | | F-057 |
| 12 | 9 Switch, alone | |

19 runs in 12 steps: 9 new, 10 already planned.

**Never side by side:**
- `book-view.tsx`: 2, 6, F-042, F-044
- `app.tsx` and toolbar: 3, 4, F-041, F-042
- side panels: 4, F-048, F-049, F-055
- `f/library/`: 4, 5, 8, F-051, F-056, F-057

Step 2 shares `app.tsx`, and step 6 `ipc.ts`, in separate places (g); the plans must confirm.

## The three numbers
1. **9 features: 1 S, 5 M, 3 L.** Likeliest to grow: 4 and 9. If 9 has to be split, it is 10.
2. **3 slots saved (g):** one conversion each for F-041, F-049, and F-056 with F-057. Built in the old design first, the migration is about 12 features.
3. **Riskiest: 6, Margin slips.** It changes page size and layout, and must hold for right-to-left, cross-page and turned pages, "+3" and keyboard order. Start it with a short trial on a crowded spread; if page jumps feel wrong, keep the margin space reserved while margins are on.
