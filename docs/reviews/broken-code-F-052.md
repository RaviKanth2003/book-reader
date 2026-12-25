# F-052 broken-code check (Team C tester)

Each rule was broken once in a copy of the worktree; the named test was run against the broken version.
"Strengthened": the test of the build commit still passed, so a test was added or extended; it now fails on the
broken version and passes on the real code. e2e tests are in `e2e/black-dark.spec.ts`; unit tests in
`src/shared/themes.test.ts`, `src/renderer/src/lib/look-palette.test.ts` and `peek-controller.test.ts`.

| Rule | Broken version | Test | Result |
|---|---|---|---|
| AC-1 `body` black | body background uses `--surface-raised` | e2e AC1 | caught |
| AC-1 reading area black | reading area uses `bg-surface-raised` | e2e AC1 | caught |
| AC-1 toolbar black | toolbar uses `bg-surface-raised` | e2e AC1 | caught |
| AC-1 Contents panel black | panel uses `bg-surface-raised` | e2e AC1 | caught |
| AC-1 indicator row pixel black | row background `#010101` | e2e AC1 | caught |
| AC-1 black in the Japanese look too | Aizome Night `--reading-bg` back to `#0c111b` | e2e AC1 | caught |
| AC-1 Light and Sepia unchanged | Classic Light `--surface` `#fefefe` | e2e AC1 | caught |
| AC-2 `LOOK_BACKGROUNDS` Classic dark `#000000` | `#010101` | unit F052_AC2 | caught |
| AC-2 `LOOK_BACKGROUNDS` Japanese dark `#000000` | `#121826` | unit F052_AC2 | caught |
| AC-2 equals `styles.css` `--bg` | Aizome Night `--bg` `#010101` | unit F052_AC2 | caught |
| AC-2 evening Dark gives `#000000` | `windowBackground` ignores the clock | unit F052_AC2 | caught |
| AC-2 window colour from creation | main passes empty settings | e2e AC2 | caught |
| AC-3 no pixel above 224 | filters `brightness(0.9)` | e2e AC3 | caught |
| AC-3 text contrast at least 7:1 | filters `brightness(0.55)` | e2e AC3 | caught |
| AC-3 brightness about 85% (too high) | `brightness(0.87)` | unit F052_AC3 (new) | strengthened |
| AC-3 brightness about 85% (too low) | `brightness(0.8)` | unit F052_AC3 (new) | strengthened |
| AC-3 margin paper at most 2 | `invert(0.97)` | e2e AC3 | caught |
| AC-3 canvas filter is `--page-filter` | text pages get `none` | e2e AC3 | caught |
| AC-3 ring 1px | 2px ring | e2e AC3 | caught |
| AC-3 ring in `--border` | ring in `--surface-raised` | e2e AC3 | caught |
| AC-3 ring on all four sides | bottom line only | e2e AC3 | caught |
| AC-3 both canvases above fit | detail canvas without filter | e2e AC3 | caught |
| AC-4 scanned token equals text token | scanned back to the old dim filter | e2e AC4 | caught |
| AC-4 scanned token equals text token | scanned `invert(0.9)` | e2e AC4 | caught |
| AC-4 scanned paper at most 16 | both filters `invert(0.9)` | e2e AC4 | caught |
| AC-4 mean luminance at most 0.10 | both filters the old dim filter | e2e AC4 | caught |
| AC-4 filtered on the first paint | canvas visible before it is rendered | e2e AC4 | caught |
| AC-4 peek of a scanned page follows its token | `peekFilter` always returns the text token | unit `peekFilter` | caught |
| AC-4 Light and Sepia tokens unchanged | Light scanned `brightness(0.99)` | e2e AC4 | caught |
| AC-5 `--surface-raised` not black | `#000000` | unit F052_AC5 | caught |
| AC-5 raised luminance at most 0.01 | Japanese `#1c2028` | unit F052_AC5 | caught |
| AC-5 `--border` at least 1.5:1 | `#252030` | unit F052_AC5 | caught |
| AC-5 `--text` at most 18:1 | `#f4f4f4` | unit F052_AC5 | caught |
| AC-5 `--text` at least 12:1 | Japanese `#c0c0c0` | unit F052_AC5 | caught |
| AC-5 `--text-muted` at least 7:1 | `#8a849c` | unit F052_AC5 | caught |
| AC-5 focus ring at least 3:1 | Japanese `#404858` | unit F052_AC5 | caught |
| AC-5 focus ring is `--focus-ring` | `:focus-visible` outline in `--accent` | e2e AC5 (new check) | strengthened |
| AC-5 Library card background | `bg-surface` | e2e AC5 | caught |
| AC-5 Library card edge | no border or ring | e2e AC5 | caught |
| AC-5 highlight pill background | `bg-surface` | e2e AC5 | caught |
| AC-5 highlight pill edge | no ring | e2e AC5 | caught |
| AC-5 note editor background | `bg-surface` | e2e AC5 | caught |
| AC-5 note editor edge | no border or ring | e2e AC5 | caught |
| AC-5 toast background | `bg-surface` | e2e AC5 | caught |
| AC-5 toast edge | no border or ring | e2e AC5 | caught |
| AC-5 Meaning card is `--surface` | `bg-surface-raised` | e2e AC5 | caught |
| AC-5 Meaning card line | no border or ring | e2e AC5 | caught |
| AC-5 search box background | `bg-surface` | e2e AC5 | caught |
| AC-5 search box edge | no border or ring | e2e AC5 | caught |
| AC-5 go-to dialog background | `bg-surface` | e2e AC5 | caught |
| AC-5 go-to dialog edge | no ring | e2e AC5 | caught |
| AC-5 link peek background | `bg-surface` | e2e AC5 | caught |
| AC-5 link peek edge | no border or ring | e2e AC5 | caught |
| AC-5 side panel line | Contents panel without `border-l` | e2e AC5 | caught |
| AC-6 search match at least 2:1 | `#ff947840` | e2e AC6 | caught |
| AC-6 text on a match at least 4.5:1 | `#ff9478b0` | e2e AC6 | caught |
| AC-6 current band 0.15 above another | current equals other | e2e AC6 | caught |
| AC-6 `--search-hit-current` `#ff94786f` (weaker) | `#ff94786b` | unit F052_AC6 (new) | strengthened |
| AC-6 `--search-hit-current` `#ff94786f` (stronger) | `#ff947873` | unit F052_AC6 (new) | strengthened |
| AC-6 outline 2px | 1px | e2e AC6 | caught |
| AC-6 outline coral | `--accent` | e2e AC6 | caught |
| AC-6 selection at least 2:1 | 30% | e2e AC6 | caught |
| AC-6 text in selection at least 4.5:1 | 65% | e2e AC6 | caught |
| AC-6 selection exactly 42% | 45% | e2e AC6 (new check) | strengthened |
| AC-6 Light and Sepia selection stays 35% | 42% rule for every theme | e2e AC6 | caught |
| AC-6 highlight band at least 2:1 | opacity 0.2 | e2e AC6 | caught |
| AC-6 text in highlight at least 4.5:1 | opacity 0.7 | e2e AC6 | caught |
| AC-6 `--highlight-opacity` stays 0.35 | 0.38 | unit F052_AC6 (new) | strengthened |
| AC-6 five different band colours | sky equals mint | e2e AC6 | caught |
| AC-6 Light search fills unchanged | Light `--search-hit` `#ff7a5940` | e2e AC6 | caught |
| AC-7 error background black | `bg-surface-raised` | e2e AC7 | caught |
| AC-7 warning icon `--danger` | `text-warning` | e2e AC7 | caught |
| AC-7 sentence `--text` | `text-danger` | e2e AC7 (new check) | strengthened |
| AC-7 sentence at least 4.5:1 | `text-border` | e2e AC7 | caught |
| AC-7 loading background `--surface-raised` | `bg-surface` | e2e AC7 | caught |
| AC-7 loading edge | no ring on a loading page | e2e AC7 | caught |
| AC-7 error edge | no ring on a failed page | e2e AC7 | caught |
| AC-7 nothing white while loading | canvas visible before it is rendered | e2e AC7 | caught |

Not observable, so not broken: in Dark, "page 3 takes the scanned token, not the text token" (the two
tokens have one value by AC-4; `F005_AC5_mixedScannedFilters` and the `peekFilter` rows hold the choice by kind).

App faults found: none.
