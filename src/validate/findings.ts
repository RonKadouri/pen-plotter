import type { Violation } from '../core/types'

type Values = Violation['values']

/** The rule each code belongs to, and its sentence. A name in braces is filled in from the values. */
const FINDINGS = {
  'command-not-allowed': [1, 'This command is not on the list of permitted commands: {text}'],
  'bad-syntax': [1, 'This line is not one plain command: {text}'],
  'bad-parameter': [1, 'This command has a parameter that is repeated, unknown or out of place: {text}'],
  'lower-case': [1, 'This command has a small letter, and some printers skip such a line. Write it in capitals: {text}'],
  'missing-units': [1, 'G21 (millimetres) has to come before the first movement.'],
  'missing-absolute': [1, 'G90 (absolute positions) has to come before the first movement.'],
  filament: [2, 'E and T work the filament and may not appear outside a comment: {text}'],
  heating: [3, 'The heaters may only be switched off, with S0 and nothing else: {text}'],
  fan: [4, 'The fan may only be switched off, with S0: {text}'],
  'homing-missing': [5, 'The file never homes the printer with G28.'],
  'homing-repeated': [5, 'The printer may be homed only once.'],
  'homing-after-pause': [5, 'Homing after the pause would drive the lowered pen into the bed.'],
  'homing-after-move': [5, 'Homing has to come before any movement.'],
  'homing-partial': [5, 'Homing has to cover every axis, so G28 takes no parameters: {text}'],
  'first-move-not-lift': [6, 'Straight after homing the nozzle has to go straight up, to 30 mm or more: {text}'],
  'descent-before-pause': [7, 'The nozzle is at {z} mm, below the travel height, before the pause.'],
  'pause-missing': [7, 'The file has no pause (M400 U1) in which to lower the pen.'],
  'too-low': [8, 'The nozzle goes down to {z} mm. The lowest height allowed is {min} mm.'],
  'ink-height': [8, 'The pen draws at {z} mm. It may draw at {draw} mm only.'],
  'contact-out-of-range': [8, 'The contact height in the pen profile is {z} mm. It has to be from {min} to {max} mm.'],
  'low-travel': [9, 'Travel at {z} mm is too low: it has to clear {min} mm.'],
  'nozzle-out-of-bed': [10, 'The nozzle goes to {axis} {value} mm, outside the range from 0 to {max} mm.'],
  'tip-off-paper': [11, 'The pen is down at X {x}, Y {y} mm on the paper, outside the sheet or the bed.'],
  'tip-at-clips': [11, 'The pen tip goes to X {x} mm on the bed. The paper clips leave it {min} to {max} mm.'],
  'position-unknown': [11, 'It is not known where the pen touches the paper.'],
  'draw-too-fast': [12, 'The pen is on the paper at {speed} mm/s. The limit is {max} mm/s.'],
  'travel-too-fast': [12, 'The pen travels at {speed} mm/s. The limit is {max} mm/s.'],
  'speed-missing': [12, 'This movement has no speed: there is no F before it, or F is zero.'],
  'end-too-low': [13, 'The file ends with the nozzle at {z} mm. It has to end at {min} mm or higher.'],
} as const satisfies Record<string, readonly [rule: number, sentence: string]>

export type FindingCode = keyof typeof FINDINGS

/** Something that breaks a rule, before it is tied to a line. */
export interface Finding {
  readonly code: FindingCode
  readonly values: Values
}

export const NO_FINDINGS: readonly Finding[] = []

export const finding = (code: FindingCode, values: Values = {}): Finding => ({ code, values })

/** The finding, or nothing when the problem is not there. */
export const findingIf = (isBroken: boolean, code: FindingCode, values?: Values): readonly Finding[] =>
  isBroken ? [finding(code, values)] : NO_FINDINGS

/** `line` is 0 for a problem of the whole file. */
export function toViolation({ code, values }: Finding, line: number): Violation {
  const [rule, sentence] = FINDINGS[code]
  const message = sentence.replace(/\{(\w+)\}/g, (_all, name: string) => String(values[name]))
  return { rule, line, message, code, values }
}

/** A number as it is, or a question mark when there is none. */
export const orUnknown = (value: number | null): number | string =>
  value !== null && Number.isFinite(value) ? value : '?'

/** A calculated number, to the 0.01 mm the file itself is written in. */
export const rounded = (value: number): number | string =>
  // `|| 0` turns -0 into 0, which some number formats would show with its sign.
  orUnknown(value) === '?' ? '?' : Math.round(value * 100) / 100 || 0
