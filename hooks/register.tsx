import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Lens, LensResult, Stage, Status, Verdict } from '../types'

const TOOL = 'mcp__workflow__status'
const STAGES: readonly Stage[] = ['idle', 'spec', 'build', 'review', 'fix', 'done']
const LENSES: readonly Lens[] = ['code', 'security', 'ui']
const VERDICTS: readonly Verdict[] = ['running', 'pass', 'findings', 'fixed', 'skipped']
const TRACK: readonly Stage[] = ['spec', 'build', 'review', 'done']
const IDLE: Status = { stage: 'idle', title: '', lenses: {}, reviewed: '' }
const REVIEWER = /^(?:workflow:)?review-(code|security|ui)$/
const REVISION = /^[0-9a-f]{7,64}$/

// Change the tag when Status changes shape: it declines what an earlier
// version stored, which outlives a reload.
const status = atom({ plugin: 'workflow', key: 'status' } as const, IDLE, {
  shape: 'status-2',
})

const isStage = (value: unknown): value is Stage =>
  STAGES.includes(value as Stage)
const isLens = (value: unknown): value is Lens => LENSES.includes(value as Lens)
const isVerdict = (value: unknown): value is Verdict =>
  VERDICTS.includes(value as Verdict)

/** Marks every lens with open findings as fixed. */
const settle = (lenses: Status['lenses']): Status['lenses'] => {
  const settled: Status['lenses'] = {}
  for (const lens of LENSES) {
    const result = lenses[lens]
    if (result) {
      settled[lens] = result.verdict === 'findings' ? { ...result, verdict: 'fixed' } : result
    }
  }

  return settled
}

/** Applies one status report; a subagent may only report its own lens. */
const apply = (
  current: Status,
  input: Record<string, unknown>,
  isSubagent: boolean,
): Status => {
  let next = current

  if (!isSubagent && isStage(input.stage)) {
    // Only a new spec (or idle) starts over: a re-review, an amendment or a
    // fix round keeps the earlier results and the reviewed revision.
    const isFresh = input.stage === 'spec' || input.stage === 'idle'
    next = isFresh
      ? { ...IDLE, stage: input.stage, title: input.stage === 'idle' ? '' : next.title }
      : {
          ...next,
          stage: input.stage,
          // Done means nothing is left open, so open findings count as fixed.
          lenses: input.stage === 'done' ? settle(next.lenses) : next.lenses,
        }
  }

  if (!isSubagent && typeof input.title === 'string' && input.title.trim()) {
    next = { ...next, title: input.title.trim().slice(0, 60) }
  }

  if (!isSubagent && typeof input.reviewed === 'string' && REVISION.test(input.reviewed.trim())) {
    next = { ...next, reviewed: input.reviewed.trim() }
  }

  if (isLens(input.lens) && isVerdict(input.verdict)) {
    const count = Number(input.findings)
    const previous = next.lenses[input.lens]
    const findings =
      Number.isFinite(count) && count > 0
        ? Math.floor(count)
        : input.verdict === 'fixed'
          ? (previous?.findings ?? 0)
          : 0
    next = {
      ...next,
      lenses: { ...next.lenses, [input.lens]: { verdict: input.verdict, findings } },
    }
  }

  return next
}

/** What the tool answers: enough for a skill to pick up where the last run stopped. */
const describe = (current: Status): string => {
  const lenses = LENSES.flatMap(lens => {
    const result = current.lenses[lens]
    if (!result) return []

    return [
      result.findings && result.verdict !== 'pass'
        ? `${lens} ${result.verdict} (${result.findings})`
        : `${lens} ${result.verdict}`,
    ]
  })

  return [
    `Workflow status: ${current.stage}.`,
    current.reviewed ? `Last reviewed revision: ${current.reviewed}.` : 'No review recorded yet.',
    lenses.length ? `Lenses: ${lenses.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

type Fill = 'success' | 'warning' | 'claude'

// The pills' dimmed grounds on graphical surfaces: the theme has no dimmed key
// for these colours and a hook cannot read its values, so each is a fixed
// approximation at about 15% alpha, which lets the surface's ground through.
const TINT: Record<Fill, string> = {
  success: '#4eba6526',
  warning: '#ffc10726',
  claude: '#d7775726',
}

/** A lens's pill: its fill, or none while it runs or was skipped. */
const lensFill = (result: LensResult): Fill | undefined => {
  if (result.verdict === 'pass' || result.verdict === 'fixed') return 'success'
  if (result.verdict === 'findings') return 'warning'

  return undefined
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'status',
      isDeferred: false,
      description:
        'Report progress of the /workflow:spec, /workflow:amend and /workflow:review loop to the status row above the prompt, ' +
        'and read it back: the answer names the stage, the last reviewed revision and each lens result. ' +
        'The main session sets `stage`, a short `title` and, after a review, `reviewed` (the commit id it looked at); ' +
        'a review lens sets `lens`, `verdict` and `findings`; the main session sets a lens to `fixed` once its findings are fixed. ' +
        'Call it only where those skills say to.',
      inputSchema: {
        type: 'object',
        properties: {
          stage: { type: 'string', enum: [...STAGES] },
          title: { type: 'string', description: 'At most six words naming the change.' },
          reviewed: {
            type: 'string',
            description: 'Full commit id (hex) of the revision the review just looked at.',
          },
          lens: { type: 'string', enum: [...LENSES] },
          verdict: { type: 'string', enum: [...VERDICTS] },
          findings: { type: 'integer', minimum: 0 },
        },
      },
    })

    return next(e)
  })

  on('tool.run', { tool: TOOL }, async ($, e) => {
    const input = e as unknown as Record<string, unknown>
    const updated = await update($, status, current =>
      apply(current, input, e.agentId !== undefined),
    )

    // A plugin tool's result is the text the model reads (a string).
    return { result: describe(updated) }
  })

  // Typing the skills' slash commands moves the stage even if the model
  // forgets to report it.
  const COMMAND_STAGE: Record<string, Stage> = {
    'workflow:spec': 'spec',
    'workflow:amend': 'build',
    'workflow:review': 'review',
  }
  on('prompt.submit', async ($, e, next) => {
    const stage = COMMAND_STAGE[e.command?.name ?? '']
    if (stage) {
      await update($, status, current => apply(current, { stage }, false))
    }

    return next(e)
  })

  // Starting a review lens marks it running.
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    const lens = REVIEWER.exec(e.subagent_type ?? '')?.[1]
    if (isLens(lens)) {
      await update($, status, current =>
        apply(
          current.stage === 'review' ? current : apply(current, { stage: 'review' }, false),
          { lens, verdict: 'running' },
          false,
        ),
      )
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current = await read($, status)
    if (e.props.hasSurvey || current.stage === 'idle') {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const isFix = current.stage === 'fix'
    const position = TRACK.indexOf(isFix ? 'review' : current.stage)
    const lenses = LENSES.flatMap(lens => {
      const result = current.lenses[lens]

      return result ? [{ lens, result }] : []
    })

    // A pill is a run of text with a space either side. On a graphical surface
    // it is framed: a thin border in its colour around a dimmed ground. On the
    // terminal a border would take a cell each side and two extra rows, so
    // there it is a plain filled run. Without a fill it is plain text.
    const framed = e.surface === 'desktop' || e.surface === 'vscode'
    const pill = (key: string, label: string, fill?: Fill, dim = false) =>
      fill && framed ? (
        <Box key={key} borderStyle="round" borderColor={fill} backgroundColor={TINT[fill]}>
          <Text color={fill} weight="medium">{` ${label} `}</Text>
        </Box>
      ) : fill ? (
        <Text key={key} backgroundColor={fill} color="inverseText" weight="medium">
          {` ${label} `}
        </Text>
      ) : (
        <Text key={key} dimColor={dim}>{` ${label} `}</Text>
      )

    return (
      <Box flexDirection="row" flexWrap="wrap" alignItems="center">
        <Text dimColor>workflow{current.title ? ` · ${current.title}` : ''} │ </Text>
        {TRACK.map((stage, index) => {
          const isCurrent = index === position
          const label = stage === 'review' && isFix ? 'fix' : stage
          // Steps behind are done (green); the current one is the accent, or
          // amber while findings are open; done itself is green.
          const fill: Fill | undefined =
            index < position || (isCurrent && stage === 'done')
              ? 'success'
              : isCurrent
                ? isFix
                  ? 'warning'
                  : 'claude'
                : undefined

          return (
            <Box key={stage} flexDirection="row" alignItems="center">
              {index > 0 && <Text dimColor> › </Text>}
              {pill(stage, label, fill, !fill)}
            </Box>
          )
        })}
        {lenses.length > 0 && <Text dimColor> │ </Text>}
        {lenses.map(({ lens, result }, index) => (
          <Box key={lens} flexDirection="row" alignItems="center">
            {index > 0 && <Text> </Text>}
            {pill(
              lens,
              result.verdict === 'findings' ? `${lens} ${result.findings || '!'}` : lens,
              lensFill(result),
              result.verdict === 'running' || result.verdict === 'skipped',
            )}
          </Box>
        ))}
        <Text> </Text>
        <Button key="clear" label="Clear" onPress={() => update($, status, () => IDLE)} />
      </Box>
    )
  })
}
