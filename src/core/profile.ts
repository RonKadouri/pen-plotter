import { HEIGHT_TEST, LOWEST_TEST_Z } from './heights'
import { PRINTERS, type PrinterId } from './printers'
import type { Profile } from './types'

/**
 * The values from the spec. The offsets and the contact height come from the 3D model and can be
 * about 3 mm off until they are measured on the printer.
 */
const START_TEMPLATE = `G21              ; mm
G90              ; absolute moves
M104 S0          ; nozzle heater off
M140 S0          ; bed heater off
M106 P1 S0       ; part fan off
G28              ; home, pen parked
G1 Z30 F600      ; lift clear
M106 P1 S0       ; fan off again after homing
M400 U1          ; pause: lower the pen, press Resume
G1 Z{travelZ} F600      ; travel height`

/** Where the bed stops and how fast it gets there follow the profile, so a bed that ends sooner still has an end it can reach. */
const END_TEMPLATE = `G1 Z40 F600      ; lift
G1 Y{endY} F{travelF}    ; bring the bed forward
M400             ; wait for moves to finish
M104 S0
M140 S0
M106 P1 S0`

/** The pen sits the same on every printer until it is measured: they share the front cover the mount replaces. */
export const defaultProfile = (printer: PrinterId): Profile => ({
  printer,
  bed: PRINTERS[printer].bed,
  penOffset: { x: 0, y: 15 },
  contactZ: 12,
  leanDeg: 20,
  lineWidth: 0.4,
  drawSpeed: 30,
  travelSpeed: 100,
  startTemplate: START_TEMPLATE,
  endTemplate: END_TEMPLATE,
})

export const DEFAULT_PROFILE: Profile = defaultProfile('a1-mini')

/**
 * Accepted range for each number. How large `bed` may be depends on the printer. Contact is where the height test
 * can find it, which also keeps the lowest height at 5 mm or more.
 */
export const PROFILE_LIMITS = {
  bed: { min: 50, max: Math.max(...Object.values(PRINTERS).flatMap(({ bed }) => [bed.x, bed.y])) },
  penOffset: { min: -60, max: 60 },
  contactZ: { min: LOWEST_TEST_Z, max: HEIGHT_TEST.highestZ },
  leanDeg: { min: 0, max: 45 },
  lineWidth: { min: 0.1, max: 3 },
  drawSpeed: { min: 1, max: 60 },
  travelSpeed: { min: 1, max: 150 },
} as const
