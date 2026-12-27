import type { Violation } from '../core/types'
import type { FindingCode } from '../validate/findings'

export interface CheckText {
  /** The 13 rules by name, in the spec's order. */
  readonly rules: readonly string[]
  /** What the checker found. A name in braces is filled in from the violation's values. */
  readonly findings: Readonly<Record<FindingCode, string>>
}

export const CHECKS: CheckText = {
  rules: [
    'Permitted commands',
    'No filament',
    'No heating',
    'No fan',
    'Homing only once',
    'Lift after homing',
    'Pause before drawing',
    'Drawing height and lowest height',
    'Travel in the air',
    'Nozzle limits',
    'Paper and clips',
    'Speed',
    'Safe ending',
  ],
  findings: {
    'command-not-allowed': 'This command is not on the list of permitted commands: {text}',
    'bad-syntax': 'This line is not one plain command: {text}',
    'bad-parameter': 'This command has a parameter that is repeated, unknown or out of place: {text}',
    'lower-case': 'This command has a small letter, and some printers skip such a line. Write it in capitals: {text}',
    'missing-units': 'G21 (millimetres) has to come before the first movement.',
    'missing-absolute': 'G90 (absolute positions) has to come before the first movement.',
    filament: 'E and T move filament and may not appear outside a comment: {text}',
    heating: 'Heaters may only be switched off, with S0 and nothing else: {text}',
    fan: 'The fan may only be switched off, with S0: {text}',
    'homing-missing': 'The file never homes the printer with G28.',
    'homing-repeated': 'The printer may be homed only once.',
    'homing-after-pause': 'Homing after the pause would drive the lowered pen into the bed.',
    'homing-after-move': 'Homing has to come before any movement.',
    'homing-partial': 'Homing has to cover every axis, so G28 takes no parameters: {text}',
    'first-move-not-lift': 'Straight after homing the nozzle has to go straight up, to 30 mm or more: {text}',
    'descent-before-pause': 'The nozzle is at {z} mm, below the travel height, before the pause.',
    'pause-missing': 'The file has no pause (M400 U1) in which to lower the pen.',
    'too-low': 'The nozzle goes down to {z} mm. The lowest height allowed is {min} mm.',
    'ink-height': 'The pen draws at {z} mm. It may draw at {draw} mm only.',
    'contact-out-of-range': 'The contact height in the pen profile is {z} mm. It has to be from {min} to {max} mm.',
    'low-travel': 'Travel at {z} mm is too low. It has to be at {min} mm or higher.',
    'nozzle-out-of-bed': 'The nozzle goes to {axis} {value} mm, outside the range from 0 to {max} mm.',
    'tip-off-paper': 'The pen is down at X {x}, Y {y} mm, outside the sheet or the bed.',
    'tip-at-clips': 'The pen tip goes to X {x} mm on the bed. The paper clips leave it {min} to {max} mm.',
    'position-unknown': 'It is not known where the pen touches the paper.',
    'draw-too-fast': 'The pen is on the paper at {speed} mm per second. The limit is {max}.',
    'travel-too-fast': 'The pen travels at {speed} mm per second. The limit is {max}.',
    'speed-missing': 'This movement has no speed: there is no F before it, or F is zero.',
    'end-too-low': 'The file ends with the nozzle at {z} mm. It has to end at {min} mm or higher.',
  },
}

/** The violation as a sentence. A code without one keeps the checker's own words. */
export function describeViolation({ code, values, message }: Violation): string {
  const sentence = Object.hasOwn(CHECKS.findings, code) ? CHECKS.findings[code as FindingCode] : undefined
  return sentence?.replace(/\{(\w+)\}/g, (_all, name: string) => String(values[name] ?? '?')) ?? message
}
