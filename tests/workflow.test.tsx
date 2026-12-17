import { expect, test } from 'claude-code/testing'

const TOOL = 'mcp__workflow__status'
const BAND = {
  plugin: 'workflow',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 4 },
} as const

const start = async ($: any, on: any) => {
  on('tool.register', (_: unknown, e: { name: string }) => ({
    value: { name: `${TOOL}` },
  }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
}

const bandText = async ($: any, surface: 'terminal' | 'desktop') => {
  const ui = await $.ui.mount({ ...BAND, surface })
  const texts = await ui.findAll({ type: 'Text' })
  await ui.unmount()

  return texts.map((one: { text: string }) => one.text).join('')
}

test('the row stays hidden until a stage is reported', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })
  await start($, on)

  expect(await bandText($, 'desktop')).toBe('engine')
})

test('stage, title and lens results show in the row, on every surface', async ($, on) => {
  await start($, on)
  await $.tool.call({ tool: TOOL, stage: 'review', title: 'Timeline cards' })
  await $.tool.call({ tool: TOOL, lens: 'code', verdict: 'pass', agentId: 'a1' })
  await $.tool.call({ tool: TOOL, lens: 'ui', verdict: 'findings', findings: 2, agentId: 'a2' })

  for (const surface of ['terminal', 'desktop'] as const) {
    const text = await bandText($, surface)
    expect(text).toContain('Timeline cards')
    expect(text).toContain(' review ')
    expect(text).toContain(' code ')
    expect(text).toContain(' ui 2 ')
  }
})

test('a subagent cannot move the stage or rename the change', async ($, on) => {
  await start($, on)
  await $.tool.call({ tool: TOOL, stage: 'build', title: 'Real title' })
  await $.tool.call({ tool: TOOL, stage: 'done', title: 'Hijack', agentId: 'a1' })

  const text = await bandText($, 'desktop')
  expect(text).toContain('Real title')
  expect(text).not.toContain('Hijack')
  expect(text).toContain(' build ')
  const answer = await $.tool.call({ tool: TOOL })
  expect(JSON.stringify(answer)).toContain('Workflow status: build.')
})

test('starting a review lens marks it running', async ($, on) => {
  // Stands for the engine running the Agent tool.
  on('tool.call', { tool: 'Agent' }, () => ({ result: {} }))
  await start($, on)
  await $.tool.call({ tool: TOOL, stage: 'build' })
  await $.tool.call({
    tool: 'Agent',
    description: 'Security lens',
    prompt: 'Review the change.',
    subagent_type: 'workflow:review-security',
  })

  expect(await bandText($, 'desktop')).toContain(' security ')
})

test('done checks off open findings and shows every stage passed', async ($, on) => {
  await start($, on)
  await $.tool.call({ tool: TOOL, stage: 'review', title: 'Megamenu' })
  await $.tool.call({ tool: TOOL, lens: 'code', verdict: 'findings', findings: 4, agentId: 'a1' })
  await $.tool.call({ tool: TOOL, lens: 'ui', verdict: 'findings', findings: 2, agentId: 'a2' })
  await $.tool.call({ tool: TOOL, stage: 'fix' })
  await $.tool.call({ tool: TOOL, lens: 'ui', verdict: 'fixed' })

  const fixing = await bandText($, 'desktop')
  expect(fixing).toContain('code 4')
  expect(fixing).toContain(' ui ')
  expect(fixing).toContain('fix')

  await $.tool.call({ tool: TOOL, stage: 'done' })
  const done = await bandText($, 'desktop')
  expect(done).toContain(' done ')
  expect(done).toContain(' code ')
  expect(done).not.toContain('4')
})

test('a re-review keeps the reviewed revision and results; a new spec clears them', async ($, on) => {
  await start($, on)
  await $.tool.call({ tool: TOOL, stage: 'review', title: 'Megamenu' })
  await $.tool.call({ tool: TOOL, lens: 'code', verdict: 'findings', findings: 1, agentId: 'a1' })
  await $.tool.call({ tool: TOOL, stage: 'fix', reviewed: 'abc1234def' })
  await $.tool.call({ tool: TOOL, stage: 'done' })

  const again = await $.tool.call({ tool: TOOL, stage: 'review' })
  expect(JSON.stringify(again)).toContain('Last reviewed revision: abc1234def.')
  expect(JSON.stringify(again)).toContain('code fixed (1)')

  // A lens cannot rewrite the reviewed revision.
  await $.tool.call({ tool: TOOL, reviewed: 'fff0000fff', agentId: 'a1' })
  const amended = await $.tool.call({ tool: TOOL, stage: 'build' })
  expect(JSON.stringify(amended)).toContain('abc1234def')

  const fresh = await $.tool.call({ tool: TOOL, stage: 'spec', title: 'Next feature' })
  expect(JSON.stringify(fresh)).toContain('No review recorded yet.')
  expect(await bandText($, 'desktop')).not.toContain('code')
})

test('filled pills are tinted on desktop and VS Code, solid on the terminal and mobile', async ($, on) => {
  await start($, on)
  await $.tool.call({ tool: TOOL, stage: 'review', title: 'Pills' })
  await $.tool.call({ tool: TOOL, lens: 'code', verdict: 'pass', agentId: 'a1' })
  await $.tool.call({ tool: TOOL, lens: 'ui', verdict: 'findings', findings: 1, agentId: 'a2' })

  type Look = { backgroundColor?: string; color?: string }
  const pills = async (surface: 'terminal' | 'desktop' | 'vscode' | 'mobile') => {
    const ui = await $.ui.mount({ ...BAND, surface })
    const texts = await ui.findAll({ type: 'Text' })
    const boxes = await ui.findAll({ type: 'Box' })
    await ui.unmount()

    // No pill takes a border, and so no extra height, on any surface.
    expect(boxes.filter((box: { props: { borderStyle?: string } }) => box.props.borderStyle)).toEqual([])

    return texts
      .filter((text: { props: Look }) => text.props.backgroundColor)
      .map(({ props }: { props: Look }) => ({ backgroundColor: props.backgroundColor, color: props.color }))
  }

  // spec and build behind, review current, code passed, ui with findings.
  const fills = ['success', 'success', 'claude', 'success', 'warning']
  const tint: Record<string, string> = {
    success: '#4eba6526',
    warning: '#ffc10726',
    claude: '#d7775726',
  }
  const tinted = fills.map(fill => ({ backgroundColor: tint[fill], color: fill }))
  const solid = fills.map(fill => ({ backgroundColor: fill, color: 'inverseText' }))

  expect(await pills('desktop')).toEqual(tinted)
  expect(await pills('vscode')).toEqual(tinted)
  expect(await pills('terminal')).toEqual(solid)
  expect(await pills('mobile')).toEqual(solid)
})
