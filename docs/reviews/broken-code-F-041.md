# Broken-code check: F-041 Fullscreen reading

2026-12-25. Stopped early on purpose: the learner asked for lighter testing the same day (`docs/accepted-gaps.md`). 63 of the 77 planned breaks
were tried, against the strengthened tests: 61 caught, 2 not caught. The rest were not tried.

Not caught:
- The controls appear within 200 ms (tried 400 ms late): an exact timing, so a proposed accepted gap.
- The bottom edge counts for F-038's bar: `F041_AC2` does check that the bar is seen there, but hovering the row
  shows it too, so the reader sees the bar either way.

| Rule | Broken version | Result |
|---|---|---|
| AC1 toast text `Press Esc or F11 to leave fullscreen` | full stop added | caught |
| AC3 the focused control is visible and stays | focus not followed | caught |
| AC8 a zoom set before entering is kept | zoom reset on entering | caught |
| AC2 hidden after 1,500 ms (too soon) | 1,000 ms | caught |
| AC4 first `Escape` closes go-to only | leaves although the press was used | caught |
| AC5 the Library keeps the toolbar | Library counts as reading | caught |
| The rules: the meaning popup shows toolbar and row | popup not counted | caught |
| AC6 `Menu.getApplicationMenu()` is null | a menu is set | caught |
| A jump (link, go-to, rows, search, scrubber) shows the row | only Back and B flash | caught |
| UI toast closes after 10 s (too short) | 8,000 ms | caught |
| Decisions 8: a mouse click does not hold a control | any focus holds | caught |
| AC8 toolbar on `--surface` | transparent | caught |
| AC2 hidden after 1,500 ms (too late) | 4,000 ms | caught |
| AC4 the selection survives the first `Escape` | used press also clears it | caught |
| AC5 a loading book keeps the toolbar | loading counts as reading | caught |
| The rules: a note editor shows toolbar and row | editor not counted | caught |
| AC6 no network request | main fetches a web URL | caught |
| AC4 with focus on the page, `Escape` leaves fullscreen and go-to stays | stays fullscreen while go-to is open | caught |
| UI toast closes after 10 s (too long) | 15,000 ms | caught |
| Decisions 9: closing gives focus to the page | focus stays on the opener | caught |
| AC8 toolbar keeps its bottom `--border` line | no line while reading | caught |
| AC2 visible within 200 ms | shown 400 ms late | not caught |
| UI toast tone `info` | tone `error` | caught |
| AC3 `B` shows the indicator row | no flash on B | caught |
| AC8 row has a top `--border` line | no line | caught |
| AC2 hidden is `opacity: 0` | opacity 0.2 | caught |
| AC4 `F11` does nothing with the link question open | guard removed | caught |
| UI: the button is on every screen | hidden on the Library | caught |
| AC7 the normal state is saved on entering | `beforeEnter` not wired | caught |
| The rules: outside "reading" the focus return is unchanged | page takes focus in a normal window too | caught |
| AC1 toast once per app session (no second, not after a reload) | shown on every entry | caught |
| AC3 `Alt+Left` shows the indicator row | no flash on Back | caught |
| AC8 row on `--surface` | no background | caught |
| The rules: a hidden control has `pointer-events: none` | hidden controls take the pointer | caught |
| The rules: Settings shows toolbar and row | dialog not counted | caught |
| Edge: a second launch keeps fullscreen | a handed-over path leaves fullscreen | caught |
| UI label and tooltip `Fullscreen (F11)` | `Full screen (F11)` | caught |
| AC3 a jump shows the row alone (toolbar stays hidden) | flash shows the toolbar too | caught |
| AC8 the row spans the full width | kept between the strips | caught |
| AC2 the reading area is the whole window | inset kept | caught |
| UI label `Leave fullscreen (F11)` | `Exit fullscreen (F11)` | caught |
| Decisions 7: page turns show nothing | a page change flashes the row | caught |
| AC8 text contrast 4.5:1 | toolbar title in the border colour | caught |
| The edge zones take no clicks (side strips) | the strips take the pointer | caught |
| UI `aria-pressed` | attribute removed | caught |
| AC3 keys act while controls are hidden | PageDown swallowed in fullscreen | caught |
| AC8 reduced motion: no fade | fade also with reduced motion | caught |
| AC2 the pages do not move when a control returns | reading area shrinks with the toolbar shown | caught |
| UI 32 px button | 40 px | caught |
| AC3 the open search box keeps the toolbar and row | search not counted | caught |
| UI 150 ms fade (too short) | 50 ms | caught |
| AC2 the bottom edge shows F-038's bar with the row | bottom zone not passed to the bar | not caught |
| UI button at the right end, before Settings | after Settings | caught |
| AC3 go-to keeps the toolbar and row | go-to not counted | caught |
| UI 150 ms fade (too long) | 180 ms | caught |
| Decisions 3: the mouse pointer is not hidden | `cursor: none` while reading | caught |
| UI icons `Maximize` / `Minimize` | icons swapped | caught |
| AC3 the panels keep the toolbar and row | panels not counted | caught |
| AC8 outside fullscreen the row has no surface and no border | always on a surface | caught |
| Decisions 4: controls hide only in fullscreen | hidden in a normal window too | caught |
| AC1 a repeat `keydown` is ignored | repeat toggles | caught |
| AC3 both directions: arrows mirrored | always left-to-right | caught |
| AC8 the spread is fitted to the whole screen | fit keeps the normal insets | caught |
