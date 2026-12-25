# F-049 broken-code check (Team C tester, 2026-12-25)

Breaks tried in a copy of the worktree (`git archive HEAD`, plus the new unit test). F-049 saves nothing.
Unit breaks one at a time; the three e2e breaks in one build.

| Rule | Broken version | Test | Result |
|---|---|---|---|
| Page text is never built into HTML (security) | The row's snippet set with `dangerouslySetInnerHTML` | `F049_AC5_pageTextIsNeverDrawnAsHtml` (new, `results-panel.test.ts`) | strengthened: no test covered it; the new one catches it |
| No query or snippet in logs (D10) | `setSearchQuery` logs the query | `F049_AC7_narrowAndNoTextInLogs` | caught |
| The snippet keeps the page's capitals | `pdf-api` caches the lowercased text | `F049_AC5_pageTextKeepsCaseAlsoWhenCached` | caught |
| No row of the old book is left | `reset()` keeps the matches | `F049_AC3_storeClearsRowsAndKeepsListChoice` | caught |
| A row click jumps to its match | `setCurrent` does not bump `jumpSeq` | `F049_AC3_storeClearsRowsAndKeepsListChoice` | caught |
| The current row is kept in view on `F3` | The list scrolls to the current row only the first time | `F049_AC2_rowClickJumpsAndListFollowsSteps` | caught |
| Closing the box closes the panel | The box's close leaves the `search` panel open | `F049_AC3_listFollowsQueryBoxAndBook` | caught |
