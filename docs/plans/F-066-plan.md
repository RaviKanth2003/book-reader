# Plan: F-066 Write in the margin

2026-12-26, planner (Team B). Spec `docs/features/F-066-write-in-the-margin.md` (`ready`); F-065 merged (c9ccda1).

## Spec problems

No real contradiction; nothing for the learner. For the product-owner at Gate 2:

1. **Confirmed change to the placing rule** (check 2). `placeSlips` lets the selected slip move any distance,
   so a tall editor would be pushed **up** by slips below it near the foot; AC-2 says its top stays. The
   edited item gets `pinned` (section 3).
2. **`+n` while the editor is open.** "A click outside closes" would close the editor on pointerdown, the
   margin would be placed again and `+n` would move from under the pointer. The plan: a click on `+n` opens
   the list and leaves the editor open; choosing a row closes it (saved), then selects. `Escape` with the
   focus in that list closes the list first.
3. **Failed save and a forced close.** As the spec says (decision 3), a form change closes as a page turn
   does: if saving is failing at that moment, the text not yet saved is lost (today's rule, toast shown).
4. **Today's popover, not changed:** a badge click on another highlight replaces the editor without waiting
   for its save; with a failing save the text goes. Proposed backlog line, not built here.

## Check again before the build

| # | Finding |
|---|---|
| 1 | The slip is a `<button>`; the edited row renders a `div[data-slip-editor]` instead. It does **not** carry `data-slip` (the slip CSS, Dark's clear fill included, must not apply) |
| 2 | Tall selected slip: a change is needed, see Spec problem 1 |
| 3 | `MarginSlips` is mounted after the pages. It is mounted twice, before and after the pages (no `tabindex`). On the pages only note badges (none with margins) take focus; page links are `div`s without `tabindex` |
| 4 | `FloatingButtons` passes `bounds` to the popover `NoteEditor`; kept |
| 5 | The outside-pointerdown rule excepts the badge only; it also excepts `[data-slip]` and `[data-slip-fold]` (section 3, "Opening") |
| 6 | `body:has([data-margin-bar]) [aria-label='Notifications'] { bottom: 64px }` is there; a second rule adds the centring |
| 7 | F-065's accepted gaps and QA lines: nothing contradicts this spec |

## 1. Summary

While the margins show, a highlight's slip turns into its note editor: same draft, same saving, drawn in the
margin, growing downward. Elsewhere today's popover is unchanged. The toast stack is centred above the bar and
`Tab` goes first margin, pages, second margin, bar. No saved field, IPC channel or package.

## 2. Files (all under `src/renderer/src/`)

| File | Change |
|---|---|
| `lib/margin-slips.ts` | `SlipInput.pinned` |
| `features/highlights/note-editor.tsx` | `form: 'popover' \| 'slip'`; shared draft code; close promise; registry |
| `features/highlights/open-note.ts` (new) | `openNote`, `closeOpenNote`: open only after the open one has saved |
| `features/highlights/use-note-form.ts` (new) | closes the editor when the margins start or stop showing |
| `features/highlights/margin-slips.tsx` | edited row draws the editor; click opens; `which`; folds in Tab order; wheel; focus back |
| `features/highlights/floating-buttons.tsx` | no popover while margins show or the form changes; `Add note` uses `openNote` |
| `features/highlights/use-highlight-input.ts` | `N` uses `openNote` |
| `features/highlights/index.ts` | export the hook |
| `features/book-spread/book-view.tsx` | hook; two `MarginSlips`; `data-note-margins` on the area |
| `styles.css` | one block at the end |

`notice-stack.tsx`, `note-draft.ts`, `note-badge.tsx`, the stores, `main/`, preload, `shared/`: unchanged.

## 3. Interfaces and rules

```ts
// lib/margin-slips.ts
export interface SlipInput { id: string; top: number; height: number; kind: 'note' | 'excerpt'; pinned?: boolean }
```
**Placing.** The edited row is passed to `placeSlips` as `selectedId` (in place of the selected one, which may
differ after a failed save) and with `pinned: true`. A pinned item's lowest allowed top is
`min(its forward-pass top, height - its height)`: in the **keeping** loop (`fits`), a set of slips whose
backward pass lifts it above that does not fit, so the later slip folds. In the **button** passes
(`withButtons`) the check is off: a `+n` with no room below may lift the editor by the button's room, and
nothing is over-folded. Without `pinned`, results are exactly as today.

```ts
// note-editor.tsx
type NoteEditorProps = { bookKey: string; id: string; initial: string | null; readOnly: boolean } & (
  | { form: 'popover'; anchor: Box; content: Size; bounds: { left: number; right: number } }
  | { form: 'slip'; row: HighlightRow; label: string; top: number; room: number; onDone(): void })
/** The mounted editor, if any. close() resolves true when saved and closed, false when the save failed. */
export function openNoteCloser(): { id: string; close(): Promise<boolean> } | null
// open-note.ts
export function closeOpenNote(): Promise<boolean>        // true when there is none
export function openNote(id: string): Promise<void>
// use-note-form.ts
export function useNoteForm(inSlips: boolean): { changing: boolean }
// margin-slips.tsx
MarginSlipsProps & { which: 'first' | 'second'; editor: boolean }   // first = lower page number
```

**One draft.** The editor is keyed by the highlight id and stays the same element while open: placing only
changes its `top` style. Its draft effect has no dependencies (as today). `saveAndClose` keeps one pending
promise (instead of the `closing` flag) and calls `closeNoteEditor()` only if **its own** draft is still the
mounted one (`draftRef.current === draft`): a late answer must never close the next editor. `onDone` is called
only for `Done` and `Escape`, just before closing.

**Slip children must never be reordered** (moving a focused textarea blurs it). `PageSlips` renders one keyed
`Fragment` per row in highlight order; each fold is put inside the fragment of the row after which it stands
(before the first row if above all), by `top`. That also gives `+n` its place in the `Tab` order.

**Opening.** `openNoteEditor` stays the only store way in. `openNote(id)`: returns if the highlights are
read-only or the open editor already edits this row; with no other editor it calls `openNoteEditor(id)` at
once; otherwise it awaits `close()` and opens only if that was `true`, the book is the same and `selectedId`
is still `id`. Slip click: `select(row.id)`, then `openNote(row.id)` only when `event.detail > 0`
(`Enter`/Space have 0 and only select). `+n` row: `closeOpenNote().then(...)` then F-065's select and focus.
Pointerdown outside excepts badge, `[data-slip]`, `[data-slip-fold]`: otherwise closing would move the
clicked slip before the mouse comes up, and a failing save could be replaced.

**Changing form.** `useNoteForm` holds the form last drawn. While it differs from `inSlips`, `changing` is
true and **neither** place draws an editor (the old one unmounts and saves); a layout effect then calls
`closeNoteEditor()` and records the new form. So a second draft is never made from the stale note.

**Slip editor DOM.** `div[role="group"][aria-label="Note editor"][data-testid="note-editor"]`
`[data-slip-editor][data-highlight-id]` (`data-line` when the count or `Not saved yet` shows), style
`top` and `--room` (page height); never `visibility: hidden`. Children: mark + one line
(`slipWords({ ...row, note: null }, label)`: `heading ?? text`, `dir="auto"`), label `Note`, textarea
(`aria-label="Note"`, `dir="auto"`, `maxLength` 2000, `readOnly`), the count / `Not saved yet` line only when
there is one, `Done` (primary). No X. Same key handling as the popover. The `ResizeObserver` observes
`[data-slip], [data-slip-editor]` and re-subscribes when the edited row changes (effect deps).

**Focus back.** `onDone` sets `PageSlips`' `focusNext` to the row id; the existing effect focuses the slip.
The textarea's wheel (not Ctrl) is stopped at the margin root, scrollable or not.

**CSS** (under `html[data-look='margin']`, tokens only): editor absolute, `left: 10px`, 160 px, border-box,
surface, 2 px `--focus-ring` border, radius 4, padding 8, column, gap 6; head muted, one line, ellipsis;
label 600; textarea `field-sizing: content`, padding 5px 6px, 1 px `--control-border`, `min-height: 46px`,
`max-height: max(46px, min(182px, calc(var(--room) - 108px)))` (131px with `data-line`), `overflow-y: auto`,
`resize: none`; `Done` 36 px, right. Toast, no JS measuring (CSS anchor positioning):
`[data-note-margins] { anchor-name: --book-view }` and
`body:has([data-note-margins]) [aria-label='Notifications'] { position-anchor: --book-view; left: anchor(center); right: auto; translate: -50% 0; align-items: center }`.
`data-note-margins` follows `noteMargins`, not the presence of slips.

## 4. Steps

| # | Step | ACs | Check |
|---|---|---|---|
| 1 | `pinned` in `placeSlips` | 2 | unit tests, old ones unedited |
| 2 | `note-editor.tsx`: split popover/slip forms, pending promise, own-draft guard, registry, pointerdown exceptions; `open-note.ts`; `N` and `Add note` use it | 1, 3, 4 | typecheck; `highlight-notes`, `highlight-keys` |
| 3 | `use-note-form.ts`; `FloatingButtons` draws the popover only when `!inSlips && !changing` | 4 | popover at Fit width + `Ctrl+0` saves |
| 4 | `margin-slips.tsx`: editor, click/Enter, placing, observer, focus, wheel, `+n` row | 1-5 | by hand in the built app |
| 5 | Two mounts in `book-view.tsx` (keys `first:`/`second:${view}:${index}`), fold order | 6 | `Tab` through |
| 6 | CSS block and `data-note-margins` | 2, 5 | built app, three themes |
| 7 | After the last code change: pictures (Light, Sepia, Dark: editor on an excerpt, on a long note, near the foot, the delete toast; pointer away from the rail) in an own temp folder, from a throwaway script not committed; compare with `DetailNotes.dc.html` | 2, 5 | name the folder in the report |

## 5. Tests

E2e in `e2e/margin-notes.spec.ts` (Light, 1280 x 800, highlights written before launch, AC-6's Classic part
excepted), unit in `lib/margin-slips.test.ts`. The editor is **not** a `margin-slip` and has no
`aria-current`: check selection with the hook while it is open.

| Test | Type, fixture | Asserts |
|---|---|---|
| `F066_AC2_pinnedEditorKeepsItsTop` | unit | 300 px pinned selected item with slips below near the foot: top unchanged; every id in slips or folds; order; inside `height`. Near the foot: moved up to end inside. With a `+n` that has no room below: it is placed, no slip above is folded for it |
| `F066_AC1_slipBecomesTheEditor` | e2e, highlight-text | click, `N`, `Add note`: in the margin, 160 px, top within 1 px, box focused, empty / S1's note with caret at end; selected; one editor; no popover or buttons; `Enter` on a slip selects only |
| `F066_AC2_looksAndGrows` | e2e, six highlights | sizes and frame; growth to 10 lines then scroll; top kept; wheel over the box keeps the page; S3 inside at the foot; nothing over a page; slips as before after closing; Sepia and Dark fill and frame |
| `F066_AC3_typedTextIsSaved` | e2e | 1 s save with editor open, focus, caret and text kept; `Done`, `Escape`, focus on slip, second `Escape`; keys type only; within 300 ms: (a) click S1's slip, **and S1's editor stays open**; a slip **below** the editor opens on one click; (b) page; (c) bar arrow; (d) close and restart. Each read from the file |
| `F066_AC4_marginsGoFailedSaveReadOnly` | e2e | `Ctrl+1`, Contents, 1100 px, rail button: closed, saved, badge, `N` holds `tide`; popover then `Ctrl+0`; `.json.tmp` folder: one toast, `Not saved yet`, `Done`/`Escape` and **a click on another slip** keep editor and text, file old; repaired: saved, line gone; read-only: no editor |
| `F066_AC5_emptyNoteDeleteUndo` | e2e | no `note` key, 32 px excerpt slip; toast centred within 2 px on the two pages, 16 px above the bar, over no margin; `Undo` restores; margins off: bottom right |
| `F066_AC6_tabDirectionLooksPictures` | e2e, highlight-text, rtl | `Tab` and `Shift+Tab` order with a `+n`; box to `Done`; right-to-left margins and `Tab`; S3 one editor on page 2; Classic `N` popover; saves `test-results/margin-note-editor.png` and `-dark.png` |

**Merged tests the tester updates** (the builder edits none): `F065_AC4_slipAndHighlight` (slip clicks that
expect buttons, long note or swatch become focus + `Enter`; `N` now opens the slip editor, so "the note editor
between the pages" becomes "in page 3's margin"; this test is in the regression suite) and
`F065_AC5_crowdedFold` (its two `slip(...).click()` become focus + `Enter`). Also the contract comment in
`e2e/helpers/highlight-notes.ts`, if wanted. Regression case: `F066_AC3_typedTextIsSaved`.

**Run:** `typecheck`, `lint`, `npm test -- --reporter=dot --maxWorkers=2`, then (never beside it) e2e
`margin-notes`, `highlight-notes`, `highlight-keys`, `text-highlighter`, `cross-page-highlights`,
`area-highlighter`, `margin-look`, `fullscreen`, then the regression suite. Never the full suite. Logs never
hold note text.

## 6. Dependencies

None.

## 7. Risks

- A late save answer closing the wrong editor, or a second draft from a stale note: section 3's two guards;
  AC3(a) and AC4 test them.
- React moving the focused textarea when folds change: the per-row fragments; AC3's focus assert.
- CSS anchor positioning (Chromium in Electron 45) not centring: AC5 shows it; fallback is the book view
  writing the area's centre to a CSS variable. No learner decision either way.
- `placeSlips`' change breaking F-065's placing: unpinned paths unchanged, old unit tests unedited.

## 8. Shared surfaces

- `placeSlips`: `lib/margin-slips.test.ts` (all), `F065_AC5_crowdedFold`.
- Slip click behaviour: `F065_AC4_slipAndHighlight`, `F065_AC5_crowdedFold`.
- `NoteEditor` (popover): `highlight-notes.spec.ts`, `highlight-keys.spec.ts`, `cross-page-highlights.spec.ts`,
  `fullscreen.spec.ts` (editor holds the controls): unchanged behaviour.
- Toast place (only with margins): `F066_AC5`; other specs use margins off.
- Input map (rows at Gate 2): `N`, `Escape`, `Enter` on a slip, `Tab`. Test hook, e2e helpers, start-up: none.

## 9. Accepted gaps

- A selected slip that stood lifted at a crowded foot: its editor may open a few pixels from the old top.
- A `+n` with no room below the editor lifts the editor by up to the button's height.
- `+n` opened while editing: the editor stays; `Escape` outside both may deselect with the editor still open.
- A low window where the box shrinks to two lines: not tested; a small box that scrolls.
- Library or Settings over a book with margins: a toast stands centred instead of at the right.
- A lone or centred page: the toast is centred on the reading area, not on that page.
- Count line (1,800+) and area heading in the slip: covered by the popover tests and `slipWords`; a looks fault.
- Fullscreen with the editor open; meaning popup or link preview above it: drawn order only.
- Margins going while the save is failing: the unsaved text is lost, as at a page turn today (Spec problem 3).
- Space on a focused slip (like Enter): not tested; at worst it opens the editor.
- `Escape` with the focus in the `+n` list while editing: not tested; closed by a second key or click.
- Sepia and Dark editor: only the fill and the frame are checked; the rest is a looks fault (pictures).

## Gaps for the QA team

- Editor in fullscreen; a low window; `mixed-sizes.pdf`, a rotated page, OCR text.
- Editor on a right-to-left note; a 2,000-character note; a highlight deleted or reloaded while editing.
- Another book opened with the editor open (dropped file): the old book's note is saved.
- Today's popover: badge click on another highlight while a save is failing (Spec problem 4).
- The toast's place in Classic and Japanese (the new rule is Margin only; no test looks).
- A late save answer after the editor was replaced (the own-draft guard) and two quick slip clicks while a save is slow.

## Backlog

No item is tagged `→ F-066`; `docs/backlog.md` is unchanged. The drag-past-the-page item (fast lane) says
"not beside F-066": it touches `margin-slips.tsx` and `styles.css`, so it runs after this merges.
