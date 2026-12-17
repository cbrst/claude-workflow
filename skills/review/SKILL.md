---
name: review
description: Review the current change with independent read-only lenses (code, security, UI), verify their findings, and report what is left before committing. Use only when the user types /workflow:review [revision or range].
argument-hint: "[jj revset or git range; default: the current change]"
disable-model-invocation: true
---

# /workflow:review

Optional target: $ARGUMENTS

You coordinate the review; the lenses look, you judge. Nothing in this skill
commits or pushes; it edits files only to fix verified blockers and should-fix
findings (step 6).

## 1. Find the change

First call `mcp__workflow__status` with `stage: "review"` (and a `title` if
none was set). Its answer names the last reviewed revision, if any, and each
lens's earlier result: that decides between a full review and a re-review.

- Jujutsu repo (`.jj/` exists, or `jj root` succeeds): the default target is
  the working-copy change, `jj diff --git -r @`; if `@` is empty, use `@-`.
  A target given above is a revset (`jj diff --git -r '<revset>'` for one
  change, `jj diff --git --from <a> --to <b>` for a range).
- Git repo: the default is everything not on the main branch plus uncommitted
  work (`git diff $(git merge-base HEAD main)`); a target given above is a
  range for `git diff`.
- Collect the list of changed files (`--stat`/`--name-only`). If the diff is
  empty, say so and stop.
- Note the revision you review: in jj `jj log --no-graph -r @ -T commit_id`
  (the commit id changes with every edit, so it pins exactly this state),
  in git `git rev-parse HEAD` plus the fact that uncommitted work was included.

### Re-review

When no target was given, the answer named a last reviewed revision, and that
revision is an earlier state of the same work (jj: `jj log -r <id>` still
resolves it and `jj diff --from <id> --to @` shows only follow-up edits; git:
it is an ancestor of `HEAD`), this is a re-review:

- The **delta** is `jj diff --git --from <id> --to @` (git: `git diff <id>`).
  If it is empty, say nothing changed since the last review and stop.
- Rerun only the lenses that had findings, plus any lens whose area the delta
  touches (by the rules in step 2). Leave the others alone: their earlier
  result stands, and you say so in the report.
- Each rerun lens gets the delta as what to review, the full diff command for
  context only, and its own earlier findings verbatim, to confirm each one is
  fixed or still open. It reports `pass` when all are fixed and nothing new
  turned up.

Otherwise (no earlier review, a target given, or the earlier revision is not
an ancestor, for example after a new spec) review the whole change.

## 2. Pick the lenses

Choose (for a re-review, see above):

- `workflow:review-code`: always.
- `workflow:review-security`: when the change touches anything that handles
  input from outside (requests, forms, uploads, URLs, API responses), output
  escaping, authentication or permissions, secrets or keys, shell scripts,
  database queries or migrations, file paths, or network calls.
- `workflow:review-ui`: when the change touches what a person sees or uses:
  templates, markup, styles, client-side scripts, copy, or a design system file.

Mark every lens you skip with `mcp__workflow__status` (`lens`, `verdict:
"skipped"`), and say in one line why.

## 3. Brief and start them

Start the chosen lenses in one message, in parallel, each with the Agent tool
and its `subagent_type`. Each brief holds, and only holds:

- the exact diff command and the changed files;
- the acceptance criteria, if this session has a spec (copy them verbatim);
- anything the user said about intent or constraints that the diff cannot
  show;
- for the UI lens, the local URL of the running site if you know it.

Do not tell a lens what you think is wrong: it must look with fresh eyes.

## 4. While they run

Run the validation commands the repo's agent instructions list for the areas
the change touches (lint, type-check, build, tests), on the changed files
only and never in a mode that rewrites files. Note each command and its
outcome. Check each acceptance criterion you can check yourself.

## 5. Verify, then report

When every lens has answered, check each finding against the code yourself.
Drop what is wrong or out of scope, and say briefly that you dropped it and
why; never pass a finding on unread. Then report, most severe first:

1. **Blockers**: wrong behaviour, security holes, broken criteria.
2. **Should fix**: real problems that do not block.
3. **Nits**: only if cheap; leave out the rest.

Each with `file:line`, the problem, and the fix. Then:

- **Acceptance criteria**: each one met / not met / not checked.
- **Validation**: each command run and its result.
- **Docs**: whether the repo's agent instructions (`AGENTS.md`/`CLAUDE.md`)
  need an update for a new convention, helper or pitfall this change brings.

Update `mcp__workflow__status` in one call: `reviewed` set to the revision
from step 1, and `stage: "fix"` when anything should be fixed, else
`stage: "done"`. When you dropped every finding of a lens as false, also set
that lens to `verdict: "pass"`.

## 6. Fix blockers and should-fix items

Fix every verified blocker and should-fix finding right away, without asking
first. The exception is a fix that needs a decision only the user can make (a
design or copy choice with no clear answer, a change of scope or of an
acceptance criterion, anything touching data, migrations or other
irreversible state, or a fix that contradicts what the user asked for): leave
those, and put them in the closing question. Nits are never fixed
automatically; list them for the user.

After fixing:

- Run the validation commands for what the fixes touched, and re-check each
  fixed spot yourself (in the browser for UI behaviour).
- Mark each lens whose findings you fixed `verdict: "fixed"`.
- Re-review the fixes: note the new revision, then rerun, with the re-review
  briefing from step 1, only the lenses that had findings plus any lens whose
  area the fixes touch, against the delta since the revision you recorded.
  Verify their findings as in step 5 and record the new `reviewed` revision.
- If that re-review finds new blockers or should-fix items, fix them and
  re-review once more. Stop after two automatic rounds and report what is
  still open instead of looping.

When nothing blocking is left, set `stage: "done"`.

## 7. Close

Report what you fixed automatically (each finding and its fix, one line
each), what the re-review found, and what is still open. End with one
question, the user's next decision: which nits (or held-back fixes) to take,
or, when nothing is left, whether to describe the change. For the latter,
offer a Conventional Commits message (`feat:`, `fix:`, `chore:`, …) drawn
from the diff; in a Jujutsu repo that is `jj describe`, never a git commit.
When the user then picks nits, fix them, re-check them yourself, and re-review
only if they were more than small. Scope that changes mid-way is
`/workflow:amend`, not a new spec.
