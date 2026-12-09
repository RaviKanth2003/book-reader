# Fable decision: shared dialog shell and the missing dim

2026-11-29. Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let
Fable handle it"; `docs/orchestration.md`). Sources: batch-15 triage, `docs/backlog.md` (the
2026-11-21 line from `code-review-F-022.md`), `settings-dialog.tsx:126-130`,
`data-section.tsx:176-190`, `styles.css` (`--scrim`, `--color-scrim`), `link-dialog.tsx:79`,
the ui-design skill (SKILL.md "Own small components", tokens.md `--scrim`).

No ROADMAP decision is changed. No code is edited here; the backlog lane builds it.

## Decision

**C: extract the shell into `components/ui/dialog.tsx` and give both dialogs a `--scrim` backdrop
(`backdrop:bg-scrim`).**

**Reason:** the backlog line's own trigger is met (the second dialog exists), the ui-design skill
already names Dialog as a shared component, and the dim was always intended; the token for it
exists and the learner kept it.

Why not the others:
- A (leave parked): the next dialog would copy the class string and the dead backdrop class a third
  time.
- B (extract, no look change): it moves a class that is known to build to no CSS into a shared
  file. That keeps a known defect on purpose.

## Is the dead `backdrop:bg-black/40` a bug to fix now?

**Yes.** Both dialogs ask for a dim and get none from our CSS (`--color-*` is reset, so
`bg-black/40` builds to nothing; only the browser's own faint default backdrop shows). The page
behind a modal looks active while it is not. Fix it in this same item: replace the class with
`backdrop:bg-scrim`. `bg-scrim` already builds (the link question uses it), so no new token and no
new colour.

This is a visible look change: the window dims behind Settings, and Settings dims behind the
restore confirm (two layers; that is correct, Settings can't be used while the confirm is open).
It matches the link question in all three themes.

## Limits for the build

The shell is small on purpose. It owns only what the two dialogs share:

- the native `<dialog>`, `showModal()` when `open` becomes true and `close()` when it becomes false;
- the shared classes (margin, radius, border, surface, padding, text, `backdrop:bg-scrim`);
- `aria-labelledby` / `aria-describedby` passed through.

The caller keeps what differs, as props or its own code:

- width (32rem for Settings, 28rem for the confirm);
- which element gets focus when it opens;
- `onClose` and `onCancel`, including the confirm's `stopPropagation()` and its "no Escape while
  restoring" rule. The shell must not add a close handler of its own;
- `modalOpen` and focus return. They stay in `settings-dialog.tsx`; the confirm sets neither today
  and must not start to.

No behaviour change besides the backdrop. No new dependency.

## Tests that must fail first

1. e2e, Settings open: the computed `background-color` of the dialog's `::backdrop` equals the
   theme's `--scrim` value (check Light and Dark). Today it is the browser default, so it fails.
2. The same check for the restore confirm (`data-testid="restore-confirm"`).

Must stay green, unchanged: the Settings e2e (Escape and Close return focus to the settings button,
`modalOpen` cleared) and the restore e2e (Escape or Cancel on the confirm closes the confirm only;
Settings stays open).

## Click-through

Add one line to `docs/click-through.md`: open Settings in each theme, the window behind is dimmed;
press Restore…, pick a backup, Settings is dimmed behind the confirm.
