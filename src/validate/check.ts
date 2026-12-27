import { PROFILE_LIMITS } from '../core/profile'
import type { Violation } from '../core/types'
import { finding, findingIf, NO_FINDINGS, orUnknown, toViolation } from './findings'
import type { Finding } from './findings'
import { IN_THE_AIR, touchAfter } from './ink'
import type { Touch } from './ink'
import { END_Z, SECONDS_PER_MINUTE } from './limits'
import type { SafetyContext } from './limits'
import { readLine, showCommand, splitLines } from './line'
import type { Effect, MoveEffect } from './line'
import { follow, isMovement, UNKNOWN } from './motion'
import type { Position } from './motion'
import { checkMove, driftOf, isHovering, limitsOf } from './move-rules'
import type { Limits } from './move-rules'

const MAX_VIOLATIONS = 500

/** What the lines so far have done to the printer. A line number is 0 for what has not happened. */
interface Progress {
  readonly position: Position
  /** mm per minute. 0 before the first F. */
  readonly feed: number
  /** How far the tip has gone sideways since it came below the travel height or left the paper, mm. */
  readonly drift: number
  readonly touch: Touch
  readonly unitsLine: number
  readonly absoluteLine: number
  readonly firstMoveLine: number
  /** The line that set the present height. */
  readonly heightLine: number
  readonly isHomed: boolean
  readonly isPaused: boolean
  /** True from homing until the next movement. */
  readonly needsLift: boolean
}

interface Step {
  readonly progress: Progress
  readonly findings: readonly Finding[]
}

const START: Progress = {
  position: UNKNOWN,
  feed: 0,
  drift: 0,
  touch: IN_THE_AIR,
  unitsLine: 0,
  absoluteLine: 0,
  firstMoveLine: 0,
  heightLine: 0,
  isHomed: false,
  isPaused: false,
  needsLift: false,
}

/**
 * Checks the finished text of a G-code file against the 13 safety rules.
 * The file may be saved only when the list is empty. Whole-file findings have line 0 and come first.
 */
export function checkSafety(text: string, context: SafetyContext): readonly Violation[] {
  const limits = limitsOf(context)
  const found: Violation[] = []
  let progress = START
  splitLines(text).forEach((raw, index) => {
    const { effect, problems } = readLine(raw)
    const step = takeStep(progress, effect, raw, index + 1, limits)
    progress = step.progress
    if (found.length >= MAX_VIOLATIONS) return
    for (const problem of problems) found.push(toViolation(finding(problem, { text: showCommand(raw) }), index + 1))
    for (const each of step.findings) found.push(toViolation(each, index + 1))
  })
  return [...checkContext(context), ...checkWholeFile(progress), ...found]
    .toSorted((a, b) => a.line - b.line)
    .slice(0, MAX_VIOLATIONS)
}

/** The rules trust the profile and the sheet, so a file is refused when these make no sense, whatever it says. */
function checkContext({ profile, paper }: SafetyContext): readonly Violation[] {
  const { bed, penOffset, contactZ, leanDeg } = profile
  const { width, height, originX, originY } = paper
  const { min, max } = PROFILE_LIMITS.contactZ
  const numbers = [contactZ, bed.x, bed.y, penOffset.x, penOffset.y, leanDeg, width, height, originX, originY]
  return [
    ...findingIf(!numbers.every(Number.isFinite), 'position-unknown'),
    ...findingIf(!(contactZ >= min && contactZ <= max), 'contact-out-of-range', { z: orUnknown(contactZ), min, max }),
  ].map((each) => toViolation(each, 0))
}

function takeStep(progress: Progress, effect: Effect, raw: string, line: number, limits: Limits): Step {
  switch (effect.kind) {
    case 'none':
      return { progress, findings: NO_FINDINGS }
    case 'units':
      return { progress: { ...progress, unitsLine: progress.unitsLine || line }, findings: NO_FINDINGS }
    case 'absolute':
      return { progress: { ...progress, absoluteLine: progress.absoluteLine || line }, findings: NO_FINDINGS }
    case 'home':
      return takeHoming(progress)
    case 'pause':
      return takePause(progress, raw)
    case 'move':
      return takeMove(progress, effect, raw, line, limits)
  }
}

/** Rule 5. */
function takeHoming(progress: Progress): Step {
  return {
    progress: { ...progress, position: UNKNOWN, heightLine: 0, drift: 0, touch: IN_THE_AIR, isHomed: true, needsLift: true },
    findings: [
      ...findingIf(progress.isHomed, 'homing-repeated'),
      ...findingIf(progress.isPaused, 'homing-after-pause'),
      ...findingIf(progress.firstMoveLine > 0, 'homing-after-move'),
    ],
  }
}

/** Rule 6 once more: straight after homing the nozzle is at the bed, and there is no room to lower the pen. */
function takePause(progress: Progress, raw: string): Step {
  return {
    progress: { ...progress, isPaused: true },
    findings: findingIf(progress.needsLift, 'first-move-not-lift', { text: showCommand(raw) }),
  }
}

function takeMove(progress: Progress, effect: MoveEffect, raw: string, line: number, limits: Limits): Step {
  const feed = effect.feed ?? progress.feed
  if (!isMovement(effect)) return { progress: { ...progress, feed }, findings: NO_FINDINGS }
  const from = progress.position
  const to = follow(from, effect)
  const drift = driftOf(from, to, limits)
  const findings = checkMove(
    {
      raw,
      effect,
      from,
      to,
      speed: feed / SECONDS_PER_MINUTE,
      isBeforePause: !progress.isPaused,
      isFirstAfterHoming: progress.needsLift,
      driftBefore: progress.drift,
      drift,
      touch: progress.touch,
    },
    limits,
  )
  return {
    progress: {
      ...progress,
      position: to,
      feed,
      drift: isHovering(to.z, limits) ? progress.drift + drift : 0,
      touch: touchAfter(progress.touch, from, to, limits),
      firstMoveLine: progress.firstMoveLine || line,
      heightLine: effect.z === null ? progress.heightLine : line,
      needsLift: false,
    },
    findings,
  }
}

/** What can only be told once the whole file has been read. */
function checkWholeFile(progress: Progress): readonly Violation[] {
  const { position, unitsLine, absoluteLine, firstMoveLine, heightLine, isHomed, isPaused } = progress
  const missing = [
    ...findingIf(unitsLine === 0, 'missing-units'),
    ...findingIf(absoluteLine === 0, 'missing-absolute'),
    ...findingIf(!isHomed, 'homing-missing'),
    ...findingIf(!isPaused, 'pause-missing'),
  ]
  const isLate = (line: number): boolean => firstMoveLine > 0 && line > firstMoveLine
  const late = [
    ...findingIf(isLate(unitsLine), 'missing-units'),
    ...findingIf(isLate(absoluteLine), 'missing-absolute'),
  ]
  const ending = findingIf(position.z === null || position.z < END_Z, 'end-too-low', {
    z: orUnknown(position.z),
    min: END_Z,
  })
  return [
    ...missing.map((each) => toViolation(each, 0)),
    ...late.map((each) => toViolation(each, firstMoveLine)),
    ...ending.map((each) => toViolation(each, heightLine)),
  ]
}
