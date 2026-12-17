# workflow

A light, repo-agnostic loop for working with Claude Code: spec, build in the
main session, review with independent read-only lenses, then describe the
change. Project rules come from the repo's own `AGENTS.md` (or `CLAUDE.md`)
and `DESIGN.md`; nothing here is specific to one project.

## Install

```
/plugin marketplace add cbrst/claude-workflow
/plugin install workflow@claude-workflow
```

With Home Manager, the repository can also be a flake input (`flake = false`)
copied into `~/.claude/skills/workflow` as a personal plugin.

## Commands

- `/workflow:spec <request>`: writes a short spec in the chat (goal, scope,
  numbered acceptance criteria, approach, risks, facts vs assumptions, open
  questions) and waits for approval. Changes no files.
- `/workflow:review [revset or range]`: reviews the current change (in a
  Jujutsu repo `@`, else the branch against `main`). It picks the lenses the
  diff needs, runs the repo's validation commands, verifies every finding
  itself, fixes blockers and should-fix findings straight away (except
  those that need the user's decision), re-reviews the fixes (two rounds at
  most), and reports what it fixed, the nits, the acceptance criteria, and
  whether the agent instructions need an update. It ends with a question;
  it never commits. When the status names an earlier review of
  the same work, it re-reviews only the delta since then (`jj diff --from
  <reviewed commit> --to @`), with the lenses that had findings or whose area
  the delta touches, each checking its earlier findings.
- `/workflow:amend <what changes>`: changes the scope of the work in
  progress: the acceptance criteria again, marked new, changed or dropped,
  keeping the title and earlier results. Waits for approval like the spec.

## Review lenses

Read-only agents (`Read`, `Grep`, `Glob`, `Bash` for reading, and the status
tool), started in parallel:

- `workflow:review-code`: always.
- `workflow:review-security`: input handling, auth, secrets, shell, queries,
  migrations, network.
- `workflow:review-ui`: templates, styles, client scripts, copy; runs the
  impeccable detector when the repo has it.

## Status row

A row above the prompt shows the change's title, the steps (`spec › build ›
review › done`, `fix` while findings are open) and each lens. Steps behind are
green pills, the current one an accent pill (amber for `fix`, green for
`done`); a lens is a green pill when it passed or its findings were fixed, an
amber pill with the number of open findings, and plain dim text while it runs
or when it was skipped. The main session marks a lens `fixed` once its
findings are fixed, and `done` checks off any still open.
The skills and lenses report through the `mcp__workflow__status` tool; typing
a command and starting a lens update it too; the tool's answer gives the
stage, the last reviewed revision and the lens results back. A lens can only
report its own result. `Clear` clears the row; a new `/workflow:spec` starts it
over.

## Install

Point Claude Code at the folder (`claude --plugin-dir <path>`, or
`CLAUDE_CODE_PLUGIN_DIRS`), or link it as `~/.claude/skills/workflow`.
`claude plugin validate .` and `claude plugin test .` check it.
