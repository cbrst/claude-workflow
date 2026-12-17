---
name: spec
description: Turn a feature request into a short, testable spec before any code is written. Use only when the user types /workflow:spec <request>.
argument-hint: <feature or change>
disable-model-invocation: true
---

# /workflow:spec

The request is: $ARGUMENTS

You write a spec in the chat and wait for the user's approval. You change no
files and run nothing consequential in this step.

## 1. Mark the stage

Call `mcp__workflow__status` with `stage: "spec"` and a `title` of at most
six words naming the change. (If the tool is missing, carry on without it.)

## 2. Read before you write

- The repo's agent instructions: `AGENTS.md`, else `CLAUDE.md`, and any doc
  they point to for the area the request touches (for UI work, `DESIGN.md` if
  it exists).
- The code the change will touch, and how similar things are already done.
- Recent history of those files when it explains a choice: in a Jujutsu repo
  (`.jj/` exists, or `jj root` succeeds) use `jj log`, else `git log`.

Keep it proportionate: a one-file tweak needs a few reads, not a survey.

## 3. Write the spec

Use these headings, and leave out any that would be empty:

- **Goal**: one or two sentences, in the user's terms.
- **Not in scope**: what a reader might expect but this change leaves out.
- **Acceptance criteria**: a numbered list. Each one can be checked by reading
  the code, running a command or looking at a page, and says which.
- **Approach**: the smallest change that meets the criteria, naming the files.
  Follow the repo's existing patterns; say where you deviate and why.
- **Risks and tradeoffs**: what could break, data or migration concerns, and
  any better alternative you would recommend instead.
- **Facts / assumptions**: keep what you verified apart from what you assume.
- **Open questions**: only the ones whose answer changes the work.

Keep it short: a spec the user reads in a minute beats a complete one.

## 4. Stop and ask

End with one question: whether to build it as written (or what to change).
Do not start building in this turn.

When the user approves, call `mcp__workflow__status` with `stage: "build"`
and build it in the main session. The acceptance criteria stay the yardstick
for `/workflow:review`.
