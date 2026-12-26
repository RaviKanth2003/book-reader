---
name: ui-design
description: Book Reader's visual design system and UI rules. Use when creating, changing or reviewing any React page, component, style, icon, empty/loading/error state, or theme in book-reader, and when writing the UI section of a feature spec.
---

# Book Reader UI design

The app has one look, **Margin: a book on a desk.** Ink on paper, quiet around the pages, in three
themes (Light, Sepia, Dark). Read `margin.md` next to this file for its rules on colour, shape, sizes
and type; this file holds the stack, states, accessibility and the review checklist. Colour, type and
spacing values are tokens (`tokens.md`); use them, never raw values.

## Principles

1. **The book is the hero.** The interface stays quiet and out of the way while reading.
2. **Colour belongs to the reader's things** (books and highlights); everything else is ink, paper or grey.
3. **Every theme is designed, not inverted.**
4. **Nothing moves for show;** everything respects "reduce motion".
5. **Clear words.** Plain messages that say what happened and what to do next.

## Stack

- **Tailwind CSS** with the design tokens as CSS variables. Themes switch with
  `data-theme="light" | "sepia" | "dark"` on `<html>`; components never check the theme in code.
- **Atkinson Hyperlegible Next** and **Mono** (variable) from `@fontsource-variable/`, imported in the
  renderer entry and the link question's page. No font is ever loaded from the internet.
- **Icons:** `lucide-react` (ISC).
- **Own small components** in `src/renderer/src/components/ui/` (Button, IconButton, Toast,
  Dialog, Input, Tooltip). Use the native `<dialog>` element for dialogs. Reuse these; don't
  restyle a plain `<button>` in a feature.

## Layout

- **Rail** on the left: Library, Notebook, the open book's tools, View, Settings at the foot. A tool's
  panel opens beside the rail.
- **Reading area:** the pages lie on the desk (`--reading-bg`); margin notes stand beside them.
- **Bar** under the pages, always drawn: arrows, Back, title, chapter, marks, page number.
- **Library, Notebook and Settings** are screens. Toasts and messages never cover the bar.

## Themes and pages

- The interface uses the theme's tokens.
- Page treatment per theme (decided 2026-11-21, built and tested in F-005; token values in `tokens.md`):
  - Light: pages as they are
  - Sepia: a warm filter on pages (`--page-filter`)
  - Dark: completely black (F-052): text pages (`--page-filter`) and scanned pages
    (`--page-filter-scanned`) are both inverted; pages and floating things have a 1px `--border` ring
    in place of a shadow (values per theme in `tokens.md`)
- Highlight colors are listed in `tokens.md`; how they blend in each theme is decided in F-008.

## Required states

Every screen or component that loads, lists or acts must show all of these:

| State | Look |
|---|---|
| Loading | A soft shimmer placeholder in the shape of what's coming; a spinner only for actions over 300 ms |
| Empty | A quiet drawing or icon, one sentence, one clear action |
| Error | `--danger` icon, the file or thing that failed, the reason, and what to do next; never a stack trace |
| Success | Usually nothing: the result itself is the feedback. A toast only for things that happen out of view |

## Accessibility

- Text contrast at least 4.5:1 (3:1 for large text and icons) in every theme. The token pairs in
  `tokens.md` meet this; new pairs must be checked.
- Every action works with the keyboard; the focus ring is always visible (`--focus-ring`).
- Icon-only buttons have an `aria-label` and a tooltip with the same text plus the shortcut.
- Don't rely on color alone: errors also have an icon and text.
- Respect `prefers-reduced-motion`: no transitions beyond simple fades.

## Do / Don't

| Do | Don't |
|---|---|
| Use tokens and their Tailwind classes | Hard-code `#fff`, `14px`, `gray-500` |
| One filled (ink) action per view | Several competing filled buttons |
| Toasts for background events (storage notices) | `alert()` or blocking dialogs for information |
| Name the file in error messages | "Something went wrong" |
| Sentence case: "Open a book" | Title Case Or ALL CAPS |

## Review checklist (code-reviewer, Gate 2)

- [ ] Only tokens; no raw colors, sizes or font names
- [ ] Looks right in Light, Sepia and Dark (Playwright screenshots of each)
- [ ] Loading, empty and error states exist where they apply
- [ ] Keyboard: every control reachable with `Tab`, visible focus, `Escape` closes overlays
- [ ] Icon-only buttons have `aria-label` and tooltip
- [ ] Contrast pairs come from `tokens.md` or were checked
- [ ] Motion respects reduced motion
- [ ] Reuses `components/ui/`; no one-off restyled native controls
- [ ] Messages are plain, friendly, and name the file or reason
