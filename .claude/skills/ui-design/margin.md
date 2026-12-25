# Margin look (v0.12, F-058 on)

Approved by the learner on 2026-12-25; it becomes the only look at F-067 ("one look is fine for me").
Until then it is the preview: `html[data-look='margin']`. **For the Margin look this file replaces the
principles, layout, "Do / Don't" and shape rules of `SKILL.md`.** Required states, accessibility and the
review checklist still apply. Classic and Japanese keep their own rules and don't change.

The look in one sentence: **a book on a desk.** Ink on paper, quiet around the pages.

Sources, later wins: `docs/design/margin/agreed-base.md` (shared rules, part 3) → `screens.md` and
`reading.md` → `buttons.md` and `textures.md` → the feature's spec. What each feature moves:
`docs/design/margin/plan.md`. Open a drawing only for a specific question; they are large.

## Rules
1. **Colour belongs to the reader's things:** the books in the Library (eight cloths, the two light ones
   dimmer in Dark: `docs/design/margin/library-piles.md` part 3) and the highlights. Everything else is ink,
   paper, desk or grey. No violet, no coral accents.
2. **Filled means "do it", framed means "chosen".** An ink block is only an action. Selected or open is a
   2 px ink frame on paper. Grey on grey only when disabled.
3. **Focus is a stitched ring:** dashed, 2 px, 2 px outside the control; ink in Light and Sepia, white in
   Dark. A chosen control with focus shows both. On a control, dashes mean
   nothing else; on the shelves they also mark a place that is empty or waiting (missing book, drop place).
4. **Shape:** 4 px corners, 1 px hairlines, no shadows. In Dark the page edge is a 1 px line.
5. **Sizes:** every control 36 px high. 44 px only for the rail, the page arrows and the one main action of
   a screen. 8 px between buttons; icons 16 px beside text, 20 in 36, 24 in 44.
6. **Type:** Atkinson Hyperlegible Next, body 15; Atkinson Hyperlegible Mono for page numbers and counts.
   Both from the app's own files.
7. **Highlight ticks and coloured squares sit only on paper,** never on the desk (contrast fails there).
   The same goes for warning and danger text.
8. **Texture only on books in the Library** (the "spine" of older texts is now the lying book). Never behind text, never in the reading view.
9. **Dark is completely black** (`#000000`) for paper, desk, bars and panels.
10. **Nothing slides in or fades for show.** The bottom bar is always drawn; fullscreen is the exception.

## In code
- Only CSS under `html[data-look='margin']` and tokens for a restyle. A component may check the look only
  where a feature's spec moves or replaces something in the layout.
- Colour values are tokens in the Margin blocks of `styles.css`; the table is in F-058's spec until that
  feature puts it in `tokens.md`.
- After each feature the app must be fully usable in all three looks: no control may be out of reach.
