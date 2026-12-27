/**
 * How the parts sit together, measured on the model files. Lengths in millimetres,
 * directions as on the printer: x to the right, y away from you, z up.
 * The zero point is the middle of the sleeve's rim, where the carrier comes to rest.
 */

export const LEAN_DEG = 20

/**
 * From the sleeve's rim down to the pen's tip, along the pen. The pen's black ring stands on
 * the cone in the carrier, 66.8 below the rim, and the tip is 19.2 further.
 */
export const RIM_TO_TIP = 86

export interface Pose {
  /** How far the carrier is raised along the pen from its resting place. */
  readonly lift: number
  /** Turn about the pen, 0 with the rib to the front. */
  readonly turnDeg: number
}

export const DRAWING: Pose = { lift: 0, turnDeg: 0 }
/** The rib stands in a notch on the rim instead of hanging in the slot. */
export const PARKED: Pose = { lift: 17, turnDeg: 60 }
/** Out of the sleeve, to show the two parts. */
export const APART: Pose = { lift: 100, turnDeg: 0 }

export type Vector = readonly [x: number, y: number, z: number]

const lean = (LEAN_DEG * Math.PI) / 180

/** Unit vector up along the pen: its top leans towards you. */
export const PEN_AXIS: Vector = [0, -Math.sin(lean), Math.cos(lean)]

/** Where the tip is, seen from the sleeve's rim. */
export function tipFromRim({ lift }: Pose): Vector {
  const reach = lift - RIM_TO_TIP
  return [PEN_AXIS[0] * reach, PEN_AXIS[1] * reach, PEN_AXIS[2] * reach]
}

/** The nozzle's tip, seen from the pen's tip as it first touches the paper: the offsets in the spec. */
export const NOZZLE_FROM_TIP: Vector = [0, 15, 12]

/** Pressing the pen onto the paper pushes it up its sleeve by this much. */
export const liftFromPress = (press: number): number => press / Math.cos(lean)

/** How far the tip moves towards you, relative to the nozzle, when the head goes down by `press`. */
export const slipFromPress = (press: number): number => press * Math.tan(lean)

/** The middle of the mount's air slots, seen from the sleeve's rim. They go through a wall that faces sideways. */
const SLOTS: Vector = [25.9, 42.9, -36.3]
/** How much that wall faces the eye, as a share, when the lines of its slots are gone and when they are all there. */
const SLOTS_GONE = 0.35
const SLOTS_CLEAR = 0.6

/**
 * How openly the air slots are seen, 0 to 1, by an eye placed relative to the sleeve's rim.
 * From the side their lines would close up into a black patch, so they fade out on the way there.
 */
export function slotClarity(eye: Vector): number {
  const [x, y, z] = [eye[0] - SLOTS[0], eye[1] - SLOTS[1], eye[2] - SLOTS[2]]
  const facing = Math.abs(x) / Math.hypot(x, y, z)
  return Math.min(1, Math.max(0, (facing - SLOTS_GONE) / (SLOTS_CLEAR - SLOTS_GONE)))
}
