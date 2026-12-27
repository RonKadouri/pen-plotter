import { useMemo, useState, type Dispatch } from 'react'
import { defaultProfile } from '../../core/profile'
import { checkProfile, type SavedProfile } from '../../core/profileFile'
import type { Point, Profile } from '../../core/types'
import { applyMeasurement } from '../../gcode'
import { toolText } from '../../i18n/tool'
import { inkOf, type CalibrationBasis, type Measured } from './calibrationBasis'
import { dotOnSheet } from './calibrationDot'
import { dateToday, formatNumber } from './format'
import { profileProblem } from './panel/profileProblem'
import type { ToolAction, ToolState } from './state'

interface Outcome {
  readonly isApplied: boolean
  readonly text: string
  /** What it says something about. With another pen or printer it is no longer true. */
  readonly profile: Profile
}

export interface Measuring {
  /** The file that is being measured: the last one saved, or else the one that would be saved now. */
  readonly basis: CalibrationBasis
  /** Nobody knows which file the offsets came from, so a dot could be counted twice. A new file has to be saved first. */
  readonly isUnknown: boolean
  /** The profile or the sheet is no longer what that file was made with. */
  readonly isOlder: boolean
  /** Where its dot should be. Null when there is none. */
  readonly expected: Point | null
  readonly typed: Measured
  readonly type: (change: Measured) => void
  readonly apply: () => void
  readonly outcome: Outcome | null
}

/** Whether a dot may be in the offsets already. A new contact height takes the date off them, but not the dot out. */
function mayHoldDot({ measuredAt, heightMeasuredAt, profile }: SavedProfile): boolean {
  const { penOffset, contactZ } = defaultProfile(profile.printer)
  const isMoved = profile.penOffset.x !== penOffset.x || profile.penOffset.y !== penOffset.y
  const hasNewHeight = heightMeasuredAt !== undefined || profile.contactZ !== contactZ
  return measuredAt !== null || (isMoved && hasNewHeight)
}

/**
 * What was measured on the calibration file, and what follows from it. Everything counts from the
 * profile and the sheet that file was made with, so applying a measurement twice changes nothing.
 */
export function useMeasuring({ paper, saved, calibrations }: ToolState, dispatch: Dispatch<ToolAction>): Measuring {
  const { profile } = saved
  const text = toolText.calibration
  const record = calibrations[profile.printer]
  const basis: CalibrationBasis = record ?? { paper, profile }
  const ink = inkOf(basis)
  const expected = useMemo(() => dotOnSheet(basis.paper, basis.profile), [basis.paper, basis.profile])
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [typed, setTyped] = useState<Measured>(record?.measured ?? {})
  // What was typed was measured on one file, and says nothing about another.
  const [typedFor, setTypedFor] = useState(ink)
  if (typedFor !== ink) {
    setTypedFor(ink)
    setTyped(record?.measured ?? {})
  }

  const type = (change: Measured): void => {
    setTyped({ ...typed, ...change })
    setOutcome(null)
  }
  const apply = (): void => {
    if (!expected || isUnknown) return
    const { dotX = expected.x, dotY = expected.y } = typed
    const next = applyMeasurement(basis.profile, expected, { dotX, dotY }, profile)
    const problem = profileProblem(toolText, checkProfile(next))
    if (problem) {
      setOutcome({ isApplied: false, text: `${text.refused} ${problem}`, profile })
      return
    }
    dispatch({ type: 'measured', basis, measured: typed, saved: { ...saved, measuredAt: dateToday(), profile: next } })
    setOutcome({ isApplied: true, text: text.applied(formatNumber(next.penOffset.x), formatNumber(next.penOffset.y)), profile: next })
  }

  const isUnknown = record === undefined && mayHoldDot(saved)
  const isOlder = record !== undefined && ink !== inkOf({ paper, profile })
  return { basis, isUnknown, isOlder, expected, typed, type, apply, outcome: outcome?.profile === profile ? outcome : null }
}
