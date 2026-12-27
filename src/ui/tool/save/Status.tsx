import { useMemo, type ReactNode } from 'react'
import type { Violation } from '../../../core/types'
import { CHECKS, describeViolation } from '../../../i18n/checks'
import { CodeLines } from '../../shared/CodeLines'
import { excerpt } from '../../shared/excerpt'
import actions from '../../shared/actions.module.css'
import styles from './Status.module.css'
import type { Verdict } from './verdict'
import { toolText } from '../../../i18n/tool'

interface StatusProps {
  readonly verdict: Verdict
  /** The file that was just saved, until something changes. */
  readonly savedName: string | null
  /** Why only a dry run of it can be saved, if so. */
  readonly dryOnly: string | null
  readonly onRetry: () => void
}

const LINES_SHOWN = 3

interface RefusalProps {
  readonly violations: readonly Violation[]
  readonly gcode: string
}

/** The first line that broke a rule, as it stands in the file. */
function Refusal({ violations, gcode }: RefusalProps): ReactNode {
  const { save: text } = toolText
  const lines = useMemo(() => gcode.split('\n'), [gcode])
  const [first] = violations
  if (!first) return null
  const { line, rule } = first
  const others = violations.length - 1

  return (
    <>
      <p>
        <strong>{text.blocked}</strong> {line > 0 ? text.line(line) : text.wholeFile}. {text.rule(rule, CHECKS.rules[rule - 1] ?? '')}. {describeViolation(first)} {others > 0 && `(${text.more(others)})`}
      </p>
      {line > 0 && (
        <div className={styles.code}>
          <CodeLines label={text.code} lines={excerpt(lines, line, LINES_SHOWN)} marked={line} />
        </div>
      )}
    </>
  )
}

/** Where the file stands, in words. */
export function Status({ verdict, savedName, dryOnly, onRetry }: StatusProps): ReactNode {
  const { save: text, file } = toolText
  switch (verdict.kind) {
    case 'idle':
    case 'working':
    case 'empty':
    case 'specks':
    case 'noRoom':
      return <p>{text[verdict.kind]}</p>
    case 'profile':
      return <p className={styles.problem}>{verdict.problem}</p>
    case 'failed':
      return (
        <p>
          <strong>{text.failed}</strong>{' '}
          <button type="button" className={`${actions.thin} ${styles.retry}`} onClick={onRetry}>
            {text.retry}
          </button>
        </p>
      )
    case 'blocked':
      return <Refusal violations={verdict.violations} gcode={verdict.gcode} />
    case 'passed':
      return (
        <>
          <p>
            <strong>{savedName ? text.saved(savedName) : text.passed}</strong> {verdict.clipped > 0 && file.clipped(verdict.clipped)} {verdict.dropped > 0 && file.dropped(verdict.dropped)}
          </p>
          {dryOnly && <p className={styles.problem}>{dryOnly}</p>}
        </>
      )
  }
}
