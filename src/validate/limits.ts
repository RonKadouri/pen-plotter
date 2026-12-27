import type { Paper, Profile } from '../core/types'

/** Rules in the spec's table. */
export const RULE_COUNT = 13

/** The nozzle never goes below this, whatever a profile claims. */
export const FLOOR_Z = 5
/** The first movement after homing has to reach this height. */
export const LIFT_Z = 30
/** The file has to end at this height or above. */
export const END_Z = 40
/** The file is written to 0.01 mm, so a number from the profile can be off by half of that, plus a little float noise. */
export const HEIGHT_ROUNDING = 0.0051
/** Shortest timed wait that leaves the user time to lower the pen. */
export const PAUSE_SECONDS = 60
/** A day. A printer that counts milliseconds may run out of digits on a much longer wait, and not wait at all. */
export const MAX_WAIT_SECONDS = 86_400
/** F is written in mm per minute. */
export const SECONDS_PER_MINUTE = 60
/** mm per second. */
export const MAX_DRAW_SPEED = 60
/** mm per second. */
export const MAX_TRAVEL_SPEED = 150

/** What the finished file is judged against. */
export interface SafetyContext {
  readonly profile: Profile
  readonly paper: Paper
  /**
   * The file is the height test, which draws at heights of its own. Only the job that writes it says so: nothing in
   * a file, a template or a profile can.
   */
  readonly isHeightTest?: boolean
}
