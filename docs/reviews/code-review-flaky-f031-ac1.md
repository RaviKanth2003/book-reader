# Code review: flaky F031_AC1 (ea79fb7)

Verdict: APPROVED

- No assertion weakened or removed; the change only adds a wait before the existing `stableSnapshot`.
- The wait is a real state, not a sleep: `expect.poll` reads `titles/titles.json` from disk and waits for at least one entry (15 s timeout). A missing file falls back to `{}`, and a half-written file throws in the poll, which retries.
- AC-1 is still proved: the same keys check (backup files equal disk files), 2 books and 2 highlights, and the byte-exact parsed comparison of every file are unchanged.
- Backlog line marked done.

Notes (not blocking): the poll line is long; a small helper would read better. Residual risk is a later write after titles.json, which `stableSnapshot` still covers.
