import type { JobInput, JobOutput, Source } from './job'

/** Everything about a job but its drawing, which the worker keeps. */
export type JobSettings = Omit<JobInput, 'source'>

export type Request =
  | { readonly kind: 'source'; readonly source: Source }
  | { readonly kind: 'run'; readonly id: number; readonly settings: JobSettings }

export type Reply =
  | { readonly kind: 'done'; readonly id: number; readonly output: JobOutput }
  | { readonly kind: 'failed'; readonly id: number; readonly message: string }
