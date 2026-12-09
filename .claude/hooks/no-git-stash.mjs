// PreToolUse hook (learner, 2026-11-27; process report R6): refuse any shell command that runs
// `git stash`. The stash is shared by every git worktree, so one team's stash or pop can take or
// drop another team's work (hard rule 7, broken six times while it was only a written rule).
// Reads the hook payload on stdin; prints a deny decision when the command contains git stash.
let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => (raw += chunk))
process.stdin.on('end', () => {
  let command
  try {
    const payload = JSON.parse(raw)
    command = String(payload?.tool_input?.command ?? '')
  } catch {
    return // not our payload: let the call through
  }
  // `git` as a command word (start, or after whitespace, ; & | or a bracket), then any global
  // options (-C <dir>, -c <k=v>, --flags), then the `stash` subcommand. Text that only mentions
  // it (a file name like no-git-stash.mjs, a quoted grep pattern) is not a match.
  const runsStash =
    /(?:^|[\s;&|()])git(?:\s+-[Cc]\s+(?:"[^"]*"|'[^']*'|\S+)|\s+--?[\w-]+(?:=\S+)?)*\s+stash\b/i
  // Quoted text (commit messages, grep patterns) only mentions the command: blank it out first.
  const unquoted = command.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""')
  if (!runsStash.test(unquoted)) return
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason:
          "Hard rule 7: the stash is shared by every team. To set work aside, make a WIP commit. " +
          "A failure your change can't have caused: report the test name as 'outside my change'; don't prove it."
      }
    })
  )
})
