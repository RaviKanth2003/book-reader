# Margin: buttons (builder)

**The rule: filled means "do it", framed means "chosen".** Black blocks are only actions; selected or open means a 2 px ink frame.

**Settled by the product owner:**
- **A choice you can pick is paper:** paper fill, ink text. Only a disabled one is grey on grey.
- **Focus is a stitched ring:** 2 px dashed, 2 px outside the control. Chosen stays a solid frame, so chosen with focus shows both. Dashes mean nothing else on a control.

**Character:** main is a book label, an ink block with a thin inner line. Second is plain paper and gains that line on hover. Chips are tags with a punched hole.

## Sizes
- **36 px:** every control, fields included.
- **44 px:** only the rail, the page arrows, and the one main action of a screen, alone on its line (`Continue on page 42`; `Open a file` at first start).
- Side padding 16 (chip 10 and 12), corner 4, edge 1, text 15/400 (main, danger, chosen 15/600), 8 px between buttons. Icons 16 beside text, 20 in 36, 24 in 44.
- State colours: DetailButtons. Danger: the spines' red, only in questions that delete.

## Width
- Settings: one 300 px column; choices share it equally; two buttons take half each. Help text under its label. Elsewhere: as wide as the words.

## Changes in the other drawings
| Drawing | Change |
|---|---|
| Reading, NotesDark, SepiaRtl | `Back to page` 32 -> 36, text 15 |
| Notes, Narrow | same; `Done` 32 -> 36; Notes: `+3` 36, open = frame, not black |
| Tools | `Back to page`, selection buttons, `Go to page 7` 32 -> 36; swatches 28 x 36. Changed: in the selection strip the side padding stays 10 to 12 and text 13, or the strip is wider than a page with margins open (404 px) |
| Library, LibraryDark | header, search, tabs 44 -> 36, buttons paper-filled; chosen tab framed; More 32 -> 36. Record: Close 36; status = menu button; chips 36 with hole; `Add to a shelf` second; `Remove from recent` quiet, 36; `Continue on page 42` stays 44 |
| Messages | Library as above; question buttons 44 -> 36; `Undo`, Close 32 -> 36 |
| FirstStart | `Add a library folder` 36, on its own line below |
| Notebook | filter 44 -> 36 |
| Panels | Close, arrows, search 44 -> 36; Export (menu button), swatches, delete 32 -> 36 |
| View | choices framed; zoom, `Go`, field 44 -> 36; page numbers 32 -> 36; `Set printed page number…` quiet, 36 |
| Pieces | buttons, choice, input, tab, focus ring as in DetailButtons |
| Buttons | Chip row moved left, Icon row right; new column `Selected + focus` |

Note badges and slips: unchanged.
