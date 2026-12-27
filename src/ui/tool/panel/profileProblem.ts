import type { ProfileIssue } from '../../../core/profileFile'
import type { ToolText } from '../../../i18n/tool'

/** The sentence for the first thing that is wrong with a profile. */
export function profileProblem({ pen }: ToolText, issues: readonly ProfileIssue[]): string | null {
  const [first] = issues
  if (!first) return null
  return Object.hasOwn(pen.problems, first.code) ? pen.problems[first.code as keyof typeof pen.problems] : pen.problems.other
}
