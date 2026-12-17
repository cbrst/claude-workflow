---
name: amend
description: Change the scope of the work in progress (new or changed acceptance criteria) without starting a new spec. Use only when the user types /workflow:amend <what changes>.
argument-hint: <what changes>
disable-model-invocation: true
---

# /workflow:amend

The amendment is: $ARGUMENTS

The work keeps its title, its jj change (or branch) and its earlier review
results; only the scope moves. You change no files in this step.

## 1. Mark the stage

Call `mcp__workflow__status` with `stage: "build"`. Its answer names the
current title and the last reviewed revision. If this session has no spec and
no title, say so and suggest `/workflow:spec` instead, then stop.

## 2. Amend the spec

Read the code the amendment touches, as `/workflow:spec` does, in proportion.
Then write only what changes:

- **Acceptance criteria**: the full numbered list again, keeping the old
  numbers, each new one marked *new*, each changed one *changed* (with the
  old wording struck or quoted), each dropped one *dropped* with the reason.
  Unchanged criteria stay as they were.
- **Approach**: only the files and steps the amendment adds or changes.
- **Risks**: only new ones, especially for work already built or reviewed.

## 3. Stop and ask

End with one question: whether to build the amendment as written. On approval
build it in the main session. The amended list is the yardstick for the next
`/workflow:review`, which reviews only what changed since the last review.
