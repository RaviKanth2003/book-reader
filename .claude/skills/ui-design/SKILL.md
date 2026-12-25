---
name: ui-design
description: Book Reader's visual design system and UI rules. Use when creating, changing or reviewing any React page, component, style, icon, empty/loading/error state, or theme in book-reader, and when writing the UI section of a feature spec.
---

# Book Reader UI design

> **Working on the Margin look (v0.12, features F-058 to F-068)?** Read `margin.md` next to this file: it
> replaces the principles, layout and shape rules below for that look.

The look in one sentence: **a cozy, colorful reading nook.** Friendly and playful around the
pages, calm on the pages themselves. Exact color, type and spacing values are in `tokens.md`
next to this file; use those tokens, never raw values.

## Principles

1. **The book is the hero.** Pages get the space and the contrast; the interface stays light and
   out of the way while reading.
2. **Friendly, not loud.** Rounded shapes, soft tinted shadows, one violet accent with coral as
   a sparing second color. Color marks what you can act on, not decoration everywhere.
3. **Every theme is designed, not inverted.** Light, Sepia and Dark each have their own palette
   in `tokens.md`.
4. **Calm motion.** Short, soft transitions (150–250 ms); nothing moves while reading unless the
   reader caused it; everything respects "reduce motion".
5. **Clear words.** Plain, warm messages that say what happened and what to do next.

## Stack

- **Tailwind CSS** with the design tokens as CSS variables. Themes switch with
  `data-theme="light" | "sepia" | "dark"` on `<html>`; components never check the theme in code.
- **Nunito** (variable) from `@fontsource-variable/nunito`, imported once in the renderer entry.
  No font is ever loaded from the internet.
- **Icons:** `lucide-react` (ISC). It isn't in the stack yet: the first plan that needs icons
  adds it, pinned exactly, and updates the stack table in `docs/stack.md`.
- **Own small components** in `src/renderer/src/components/ui/` (Button, IconButton, Toast,
  Dialog, Input, Tooltip). Use the native `<dialog>` element for dialogs. Reuse these; don't
  restyle a plain `<button>` in a feature.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ ◉ Open   Book title …               ⇄ dir   ⚙ settings       │  toolbar, 48 px, surface
├──────────────────────────────────────────────────────────────┤
│                                                              │
│   ‹    ┌────────────┬────────────┐    ›                      │  reading area: --reading-bg
│        │            │            │                           │  pages centered, gutter 8 px,
│        │   page 2   │   page 3   │                           │  soft page shadow
│        │            │            │                           │
│        └────────────┴────────────┘                           │
│                 ( xii–xiii · 12–13 of 340 )                  │  indicator pill
└──────────────────────────────────────────────────────────────┘
                                          ┌──────────────────┐
                                          │ toast            │  bottom-right, stacked
                                          └──────────────────┘
```

- **Toolbar:** slim, one row, on `--surface`. Icons with labels where space allows.
- **Reading area:** fills the rest, background `--reading-bg`. Pages sit on it like paper on a
  desk: `--page-shadow`, no border.
- **Page arrows:** large round IconButtons at the left and right edges, semi-transparent until
  hovered or focused.
- **Indicator:** a pill centered below the spread, `--surface-raised`, tabular numbers.
- **Empty state:** centered: a small colorful open-book illustration (inline SVG built from the
  tokens), a heading, the primary "Open a book" button, and the drop hint in `--text-muted`.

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
| Empty | Friendly illustration or icon, one sentence, one clear action |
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
| Use tokens: `bg-surface`, `text-muted`, `rounded-lg` | Hard-code `#fff`, `14px`, `gray-500` |
| One primary (violet) button per view | Several competing primary buttons |
| Coral for small, happy accents (a badge, the illustration) | Coral for errors (use `--danger`) |
| Toasts for background events (storage notices) | `alert()` or blocking dialogs for information |
| Name the file in error messages | "Something went wrong" |
| Sentence case: "Open a book" | Title Case Or ALL CAPS |
| Round, soft corners (`--radius-*`) | Sharp corners or heavy borders |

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

## Japanese look (F-033, v0.7)

- Two looks, Classic and Japanese, set in Settings only (no toolbar control). Components never read the look in
  code: only CSS under `html[data-look='japanese']` changes. The one allowed code check is mounting the Library art.
- Art lives only behind the Library screen shown with no book open (the Library, its empty state, loading and
  error states). Never in the reading view, over a book, in dialogs or in the Library opened over a book.
- Art is one decorative inline SVG layer: `data-art-layer`, `aria-hidden="true"`, `pointer-events: none`, no
  focusable content, `opacity: var(--art-opacity)`, motif groups `<g data-art="...">` shown per theme by CSS.
- Art is built only from `currentColor`, `var(--text)`, `var(--accent)` and `var(--coral)` (`white` and `black`
  only inside a `<mask>`); no bitmaps, `<image>`, `<img>`, `<foreignObject>`, `<filter>`, `mix-blend-mode`,
  `background-attachment: fixed`, animation or transition. Hidden under forced colours.
- Cards, folder pills and indicators on the Library keep an opaque surface background; headings sit directly on
  the art, so `--text` and `--text-muted` must keep 4.5:1 against the art blended over `--reading-bg`.
- Pages, page filters, highlight colours and search marks are the same in both looks.
