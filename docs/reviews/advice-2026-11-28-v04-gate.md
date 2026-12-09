# Advisor v0.4 release gate 2026-11-28
Build: c1ee5ce (main), packaged `release\win-unpacked\Book Reader.exe` 0.4.0 built 19:11 · Checks run: the packaged exe (one run, visible window, temporary `--user-data-dir`) and the v0.3 and v0.4 lines of `docs/click-through.md` (quiet windows, walks 18 to 22) · Not checked (and why): the three lines that need a real Explorer action or another computer (they stay "needs the learner"); v0.1b, v0.2 and v0.5 lines (not part of this gate)

**Release-blocking for v0.4: nothing found.** No data loss, freeze, crash, security fault or broken core flow in any check. 7 of 7 packaged checks pass. 13 click-through lines pass, 0 fail, 3 need the learner, 1 is a decision line. 4 findings, all non-blocking.

Screenshots are in `.advisor/shots/`, notes in `.advisor/logs/` (both git-ignored). No check failed, so no failure screenshot is listed.

## 1. Packaged exe (one run)

The app was started with `--user-data-dir` set to a temporary folder and driven with real mouse clicks and keys. The learner's `%APPDATA%\BookReader` was compared before and after: 34 files, 0 changes.

| # | Check | Result | Seen |
|---|---|---|---|
| P1 | Starts | pass | Window 0.6 s after the start, first-start screen, `pkg-01-first-start.png` |
| P2 | Opens a book | pass | A second start with `highlight-text.pdf` opened it in the same window; so did `links.pdf` and `javabook.pdf`, `pkg-02-book-open-second-launch.png` |
| P3 | Reads | pass | PageDown turned the page; `javabook.pdf` (1313 pages) showed its title after 0.5 s and was on page 13 after 12 PageDown presses, text sharp, `pkg-10-javabook-after-12-turns.png` |
| P4 | Highlights survive a restart | pass | Dragged over a sentence, pressed H, closed the app, started it again, opened the book from Recent: same page, highlight there, `pkg-03-selection-pill.png`, `pkg-05-highlight-after-restart.png` |
| P5 | The web link asks first (D15) | pass | A click on `https://example.com/` showed "Open this link in your browser?" in Light and Dark; no browser window opened. With the question open, PageDown, Right, the wheel, Ctrl+=, Ctrl+O and Ctrl+, changed nothing. Esc and Cancel closed it and nothing opened, `pkg-06-link-question-light.png`, `pkg-08-link-question-dark.png` |
| P6 | Opens in the system browser only on Yes | pass | A click on Open opened Example Domain in Edge (the default browser) and closed the question, `pkg-09-after-open.png`. This run closed that tab again |
| P7 | No network calls otherwise | pass | The app's processes owned no TCP connection and no UDP endpoint in 181 samples (one every 0.7 s, 19:24:01 to 19:27:51) and in 7 single checks; the app's own log wrote "blocked requests: 0" at each of 4 exits. A connection shorter than 0.7 s could be missed by the sampling; the part of the run before 19:24:01 is covered only by the single checks |

Also seen in the packaged app: the icon (violet square, white open book, coral ribbon) on the window, in the taskbar and as the exe's own icon (`pkg-11-taskbar.png`, `pkg-12-exe-icon.png`); the exe's details say Book Reader, 0.4.0; Settings shows the "Add to Open with" button (not clicked, it changes Windows).

## 2. Click-through lines (v0.3 and v0.4)

| Line | Result | Screenshot or note |
|---|---|---|
| D20 start | pass | `18-ct-12-restart-library.png` |
| F-011 Library | pass | `18-ct-01-library-covers.png`, `18-ct-10-after-remove-folder.png` |
| F-012 Reading progress | pass | `19-ct-02-library-recent-progress.png`, `19-ct-06-after-remove-recent.png`, `19-ct-07-deepwork-after-restart.png` ("Missing" seen 2026-11-27) |
| F-021 Direction per book | pass | `19-ct-01-deepwork-120-rtl-tooltip.png`, `19-ct-07-deepwork-after-restart.png` |
| F-013 Contents | pass | `22-ct-12-contents-collapsed.png` |
| F-014 Search | pass | `18-ct-04-search-marks.png` |
| F-018 Packaging | pass | see part 1; details read from the exe, not in Explorer |
| F-018 Open with | needs the learner | real Explorer right-click, changes the Windows list |
| F-018 One instance | pass for the packaged exe; the Explorer step needs the learner | `pkg-02-book-open-second-launch.png` |
| F-018 Criterion 1 packaged | pass | `pkg-10-javabook-after-12-turns.png` |
| F-018 First run on Windows | needs the learner | another computer or a downloaded copy |
| F-016 Colors and notes | pass | `20-ct-01-selection-pill.png`, `20-ct-03-note-editor.png`, `20-ct-04-panel-light.png`, `20-ct-08-note-editor-640.png`, `21-ct-05-cross-page-mint-note-editor-dark.png`; not looked at: swatches in Sepia and Dark, panel dots in Dark |
| Decision: note rows | for the learner | rows were 76 px, one text line plus the note line, `20-ct-04-panel-light.png` |
| F-017 Export | pass | export text in `.advisor/logs/20-ct.log`, `22-ct.log`; the Save dialog was answered by the kit |
| F-028 Link question | pass | packaged, see P5 and P6 |
| F-027 Book titles | pass | `22-ct-11-library-titles.png` |
| F-029 Cross-page highlights | pass | `21-ct-05-...-dark.png`, `21-ct-06-cross-page-deleted-sepia.png`, `21-ct-07-cross-page-undone-panel-sepia.png` |

Steps that failed on the first try because of the walk, and passed on the second: the Contents jump (two buttons share the chapter's name), the area box (the open panel had moved the page), the titles and library steps (a link question left open by the kit, see ADV-24).

## 3. Findings, ranked

None is blocking under the gate rule (data loss, freezes, crashes, security, a broken core flow).

### ADV-22 The window gets 4 px wider at every start
- **Kind:** bug · **Blocking:** no
- **Where:** packaged exe, close and start again; window sizes in this report's run (no screenshot shows it: the numbers are the window's outer size)
- **What I saw:** the window was 801 px wide when closed, 805 px after the next start and 809 px after the one after that. Position and height stayed the same. The display runs at 125% scaling; the window was at its smallest width and at the left screen edge.
- **Why it matters:** a reader who keeps a narrow window beside another app sees it creep wider, about 1 cm after 10 starts.
- **Suggestion:** save and restore the same kind of size (the window's outer bounds both times), and check it at 125% and 150% scaling.
- **Size:** S · **Lane:** fast lane
- **Done when:** after three close-and-start rounds at 125% scaling the window's width and height are the same as before the first round.

### ADV-23 The exe's details name "GitHub, Inc." as the company
- **Kind:** look · **Blocking:** no
- **Where:** `release\win-unpacked\Book Reader.exe`, file details (what Explorer → Properties → Details shows)
- **What I saw:** Product name "Book Reader", product and file version 0.4.0, file description "Book Reader": right. Company "GitHub, Inc." and copyright "Copyright (C) 2015 GitHub, Inc. All rights reserved.": these are Electron's defaults.
- **Why it matters:** the details of the learner's own app credit another company; it also looks odd next to a SmartScreen warning.
- **Suggestion:** set the copyright (and company, or leave it empty) in the packaging config.
- **Size:** S · **Lane:** fast lane
- **Done when:** the packaged exe's details show no "GitHub, Inc." in company or copyright.

### ADV-24 The advisor kit can no longer click "Open" on the link question
- **Kind:** bug in the kit, not in the app · **Blocking:** no
- **Where:** quiet walks 21 and 22, `answerLinkQuestion(app, 'open')`; notes in `.advisor/logs/22-ct.log`
- **What I saw:** with 'open' armed, the question stayed open for 6 s and no address was recorded; 'cancel' worked each time. In the packaged app a real click on Open opened the browser and closed the question (P6), so the app is fine. The open question then blocked the walk's next steps (Ctrl+L did nothing, as it should).
- **Why it matters:** the next advisor run, and any test that uses the same helper, can't check the "Yes" path in a quiet window.
- **Suggestion:** the main session checks the kit's 'open' answer against the helper it wraps.
- **Size:** S · **Lane:** fast lane (kit)
- **Done when:** a walk that arms 'open' and clicks the web link in `links.pdf` records `https://example.com/` and the question is closed.

### ADV-25 N right after H does not open the note
- **Kind:** friction · **Blocking:** no
- **Where:** quiet walk 22: select text, press H, then N; `.advisor/logs/22-ct.log` (the panel row and the export have no note)
- **What I saw:** once: after H made the highlight, N did not open the note editor and the typed note was lost; the keys went nowhere. N works after a click on the highlight (walk 20). Seen one time, not repeated.
- **Why it matters:** "highlight this and note why" is one thought; the reader has to reach for the mouse in between.
- **Suggestion:** keep the new highlight selected after H (or a colour key), so N and the colour keys act on it.
- **Size:** S · **Lane:** needs decision (changes what stays selected after a highlight)
- **Done when:** select text, press H, press N, type: the note editor is open and the text is in it.

## Already known, still seen
- ADV-04 (queued): one click on the folder's x removes the library folder with no question, `18-ct-10-after-remove-folder.png`.

## For the learner
- A Windows box "Sign in required" (work or school account) sat in the middle of the screen during the packaged run. It is not from Book Reader and this run did not touch it. The app window was moved to the left so the box didn't cover the clicks; it covers the right edge of some `pkg-*` screenshots.
- The packaged run opened one Edge tab (example.com) and closed it; the Build Board tab was left as it was.
- A started app can come up behind the browser when another program has the keyboard; it took focus when asked.
