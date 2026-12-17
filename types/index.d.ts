export type Stage = 'idle' | 'spec' | 'build' | 'review' | 'fix' | 'done'
export type Lens = 'code' | 'security' | 'ui'
/** `fixed`: the lens had findings and the main session has fixed them since. */
export type Verdict = 'running' | 'pass' | 'findings' | 'fixed' | 'skipped'
export type LensResult = { verdict: Verdict; findings: number }
export type Status = {
  stage: Stage
  title: string
  lenses: { code?: LensResult; security?: LensResult; ui?: LensResult }
  /** The revision (jj commit id or git sha) the last review looked at; '' before any. */
  reviewed: string
}

declare module 'claude-code' {
  interface PluginState {
    workflow: { status: Shaped<Status> }
  }
}
