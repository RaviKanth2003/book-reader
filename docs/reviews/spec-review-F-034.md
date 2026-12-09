# Spec review: F-034 Japanese look, step 2 (reading band, fonts, empty-state art, icon)

## Round 1 — 2026-11-29
Verdict: NEEDS CHANGES (2 blockers, 4 should, 1 nice). Light review as asked: an outline with outline ACs,
checked only for conflicts with F-033 and for missing open questions. The full Gate 1 checklist and AC
rewrites are not done; they belong after the learner answers the open questions (the spec says so itself).

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| Open questions empty | fail | 8 open questions, all waiting for the learner |
| Dependencies ready or done | fail | `depends_on: [F-033, ...]`; F-033 is `draft` |
| Out of scope listed | pass | "Out" list |
| Other items | not reviewed | outline; ACs are "written at Gate 1" |

### Findings
1. **A scope item has no AC: the toolbar seal** (blocker)
   - Where: Scope "Toolbar seal"; ACs 1 to 6
   - Problem: no AC covers the seal (presence, `aria-hidden`, only in Japanese, Classic toolbar unchanged).
     The toolbar must stay on one row at 640 px with no clipped control (F-022 UI, release "Shared rules");
     a new element left of the title can break that. Open question 5 does not mention it.
   - Suggested change: add an AC (fold into AC-4, same state): "Given the look is Japanese at 640 x 480, the
     toolbar is on one row, no control is clipped and the seal is `aria-hidden`; with Classic there is no
     seal." Add the 640 px check to open question 5.

2. **AC-2 conflicts with F-033 AC-6 unless F-033 changes** (blocker)
   - Where: AC-2 "off removes the Library art" vs F-033 AC-6 "one art layer is behind the content" whenever
     the look is Japanese
   - Problem: F-033 makes Library art unconditional; F-034 makes it depend on the new field. Without a
     stated amendment both specs, and their tests, claim the same behaviour.
   - Suggested change: add to Data and interfaces: "At Gate 2 F-033 AC-6 gains 'and Background art is on'
     and its e2e sets the field." If F-033 Q1 is answered yes, this whole piece moves into F-033.

3. **Icon sizes differ from F-018** (should)
   - Where: AC-5 "holds the 16 to 256 px sizes" vs F-018 AC "holds the sizes 16, 24, 32, 48, ..."
   - Problem: two wordings of one list; and F-018's icon source is described as "tokens' colors: `--accent`
     rounded square ... `--coral` ribbon" (Classic tokens), while F-034 fixes hex `#165E83` and `#D9482B`.
     The new icon also changes the app for Classic users (open question 4 notes this).
   - Suggested change: AC-5 cites F-018's exact size list; note F-018's icon paragraph is updated at Gate 2.

4. **Display font reaches the link question view and Settings; the scope lists only some headings** (should)
   - Where: Scope "Display font ... (Library section titles, empty-state headings, dialog titles)"; AC-3
   - Problem: F-028's question is a separate webContents with its own entry (`link-dialog/main.tsx`); its
     title is a dialog title, so it needs the font import and `data-look` (F-033 covers `data-look` only).
     Not named in Data and interfaces.
   - Suggested change: add "`link-dialog/main.tsx` imports the font and the dialog title uses it" to Data
     and interfaces, and the link question to AC-3's list.

5. **F-033 empty-state art plus F-034 motif: two layers behind one screen** (should)
   - Where: F-033 UI "States" (empty screen shows the Library art) vs F-034 Scope "Empty states" (motif behind
     the illustration)
   - Problem: the empty state would carry the full Library scene and a brush ring, moon or blossom; AC-4 only
     checks the motif. Contrast of the empty-state text over the combined art is not stated.
   - Suggested change: add an open question: keep the scene behind the empty state, or the motif only? And
     AC-4: "the empty state's text keeps 4.5:1 over both layers".

6. **Open question 3 has two numbers and no owner** (should)
   - Where: Open question 3 ("about 8 MB" estimate, "at most 30 MB" budget); AC-6 "the budget the learner sets"
   - Problem: a budget four times the estimate is loose, and F-032's limits are 1500 MB (400%) and 960 MB
     (200% with text) with a known 1.5 to 1.6 GB limit in long sessions. A 30 MB allowance can push the
     spec over its own limit while still "within budget".
   - Suggested change: add: "and the run still stays below F-032's limit"; ask the learner for the number
     before Gate 1 (the spec already says so, just remove the recommended number from AC-6's text).

7. **Missing open questions** (nice)
   - Where: Open questions
   - Problem: not asked anywhere: (a) is the band also mounted under the Library overlay while a book is open
     (see F-033 finding 2)? (b) where does a fallback font apply for a Japanese book title in a heading
     (Edge cases promises "no missing-glyph boxes" but no AC tests it)? (c) is Classic allowed to keep the
     old icon in the window (`BrowserWindow` `icon`, F-018)? (d) does the display font apply to the F-022
     Settings title, which F-033 leaves unchanged?
   - Suggested change: add them as open questions 9 to 12, or fold into the answers.

### Conflicts checked and found clean
- F-033 AC-7's "no filter, animation, blend mode, bitmap" rule is reused by AC-6; consistent.
- Dyed highlight colours are Out in both specs; consistent with Fable.
- `--art-opacity` stays 0.15 in F-033; the band reuses it (AC-1); no clash. The "about 10%" figures in
  Scope are the proposal's and are not an AC; fine at outline stage.
- The switch default (on, no `schemaVersion` bump) follows CLAUDE.md conventions.

### Fixed since the previous round
- First round; nothing to compare.
