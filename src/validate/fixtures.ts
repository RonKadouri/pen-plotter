import { DEFAULT_PROFILE } from '../core/profile'
import type { Paper, Profile, Violation } from '../core/types'
import { checkSafety } from './check'
import type { SafetyContext } from './limits'

/** For tests only. The example file from the spec, copied by hand: no code of ours produced it. */
const SPEC_LINES: readonly string[] = [
  /*  1 */ 'G21              ; mm',
  /*  2 */ 'G90              ; absolute moves',
  /*  3 */ 'M104 S0          ; nozzle heater off',
  /*  4 */ 'M140 S0          ; bed heater off',
  /*  5 */ 'M106 P1 S0       ; part fan off',
  /*  6 */ 'G28              ; home, pen parked',
  /*  7 */ 'G1 Z30 F600      ; lift clear',
  /*  8 */ 'M106 P1 S0       ; fan off again after homing',
  /*  9 */ 'M400 U1          ; pause: lower the pen, press Resume',
  /* 10 */ 'G1 Z16 F600      ; travel height',
  /* 11 */ 'G1 X60 Y95 F6000         ; travel above the start point',
  /* 12 */ 'G1 Z12 F600              ; touch the paper',
  /* 13 */ 'G1 Y95.73 Z10 F600       ; press, tip stays in place',
  /* 14 */ 'G1 X90 Y95.73 F1800      ; draw',
  /* 15 */ 'G1 Y95 Z12 F600          ; release, tip stays in place',
  /* 16 */ 'G1 Z16 F600              ; pen up',
  /* 17 */ 'G1 Z40 F600      ; lift',
  /* 18 */ 'G1 Y170 F6000    ; bring the bed forward',
  /* 19 */ 'M400             ; wait for moves to finish',
  /* 20 */ 'M104 S0',
  /* 21 */ 'M140 S0',
  /* 22 */ 'M106 P1 S0',
]

export const SPEC_FILE = `${SPEC_LINES.join('\n')}\n`

/** The spec's file for a dry run: every height raised by 10 mm and nothing else changed. */
export const DRY_RUN_FILE = SPEC_FILE.replace(/(?<=^G1.*Z)[\d.]+/gm, (z) => String(Number(z) + 10))

/** The spec's file with some lines replaced, by number. An empty string blanks a line and keeps the numbering. */
export const withLines = (changes: Readonly<Record<number, string>>): string =>
  SPEC_LINES.map((line, index) => changes[index + 1] ?? line).join('\n')

/** The spec's file with more lines put in after the given one. */
export const withInserted = (after: number, ...added: readonly string[]): string =>
  [...SPEC_LINES.slice(0, after), ...added, ...SPEC_LINES.slice(after)].join('\n')

/** The spec's file for another pen: the same line from (60, 80) to (90, 80), placed by the spec's formulas. */
export function specFileFor({ penOffset, contactZ, leanDeg }: Profile): string {
  const [drawZ, travelZ] = [contactZ - 2, contactZ + 4]
  const write = (value: number): string => value.toFixed(2)
  const [startX, endX] = [write(60 - penOffset.x), write(90 - penOffset.x)]
  const touchY = write(80 + penOffset.y)
  const drawY = write(80 + penOffset.y + (contactZ - drawZ) * Math.tan((leanDeg * Math.PI) / 180))
  return withLines({
    10: `G1 Z${write(travelZ)} F600`,
    11: `G1 X${startX} Y${touchY} F6000`,
    12: `G1 Z${write(contactZ)} F600`,
    13: `G1 Y${drawY} Z${write(drawZ)} F600`,
    14: `G1 X${endX} Y${drawY} F1800`,
    15: `G1 Y${touchY} Z${write(contactZ)} F600`,
    16: `G1 Z${write(travelZ)} F600`,
  })
}

/** What to change in the default profile for pens that hang very differently. */
export const OTHER_PENS: ReadonlyArray<Partial<Profile>> = [
  { penOffset: { x: 0, y: 0 }, leanDeg: 0 },
  { penOffset: { x: -7.5, y: -20 }, leanDeg: 45 },
  { contactZ: 9.27, leanDeg: 12.5 },
  { contactZ: 14.555 },
]

/** A sheet that covers the whole bed. */
export const FULL_SHEET: Paper = { width: 180, height: 180, originX: 0, originY: 0 }

export const CONTEXT: SafetyContext = { profile: DEFAULT_PROFILE, paper: FULL_SHEET }

export const withProfile = (changes: Partial<Profile>): SafetyContext => ({
  ...CONTEXT,
  profile: { ...DEFAULT_PROFILE, ...changes },
})

export const withPaper = (changes: Partial<Paper>): SafetyContext => ({
  ...CONTEXT,
  paper: { ...FULL_SHEET, ...changes },
})

/** A violation without its English sentence. */
export type Found = Omit<Violation, 'message'>

export const found = (rule: number, line: number, code: string, values: Violation['values'] = {}): Found => ({
  rule,
  line,
  code,
  values,
})

/** Everything the checker finds. Tests compare the whole list, so that no extra finding goes unnoticed. */
export const check = (text: string, context: SafetyContext = CONTEXT): readonly Found[] =>
  checkSafety(text, context).map(({ message: _message, ...rest }) => rest)
