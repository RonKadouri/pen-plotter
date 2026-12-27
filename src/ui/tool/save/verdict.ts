import type { Violation } from '../../../core/types'
import type { JobReport } from '../jobRunner'

/** Whether the file can be saved, and if not, why. */
export type Verdict =
  | { readonly kind: 'idle' | 'working' | 'empty' | 'specks' | 'noRoom' | 'failed' }
  | { readonly kind: 'profile'; readonly problem: string }
  | { readonly kind: 'blocked'; readonly violations: readonly Violation[]; readonly gcode: string }
  | { readonly kind: 'passed'; readonly clipped: number; readonly dropped: number }

/** Only the file for the settings on screen can pass. A result that belongs to older ones never does. */
export function verdictOn({ status, result }: JobReport, profileProblem: string | null): Verdict {
  if (profileProblem !== null) return { kind: 'profile', problem: profileProblem }
  if (status !== 'ready') return { kind: status }
  if (!result) return { kind: 'idle' }
  const { violations, toolpath, clipped, dropped, gcode, hasNoRoom } = result.output
  if (violations.length > 0) return { kind: 'blocked', violations, gcode }
  if (hasNoRoom) return { kind: 'noRoom' }
  if (toolpath.stats.strokes > 0) return { kind: 'passed', clipped, dropped }
  return { kind: dropped > 0 ? 'specks' : 'empty' }
}
