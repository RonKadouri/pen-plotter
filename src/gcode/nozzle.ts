import type { Paper, Point, Profile } from '../core/types'

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

/**
 * The pen leans, so once it touches, pushing the nozzle further down slides the tip
 * towards the front by this much.
 */
export function leanShift({ contactZ, leanDeg }: Pick<Profile, 'contactZ' | 'leanDeg'>, z: number): number {
  return Math.max(0, contactZ - z) * Math.tan(toRadians(leanDeg))
}

/** Where the nozzle must be on the bed, at height `z`, for the tip to be over `point` on the paper. */
export function nozzleAt(point: Point, z: number, paper: Paper, profile: Profile): Point {
  return {
    x: point.x + paper.originX - profile.penOffset.x,
    y: point.y + paper.originY + profile.penOffset.y + leanShift(profile, z),
  }
}
