import type { Pose } from './assembly'

/** The poses the carrier passes through, first to last. */
export type PoseRoute = readonly [Pose, ...Pose[]]

/** High enough for the rib to turn over the rim, mm. */
const TURNING_LIFT = 20
/** mm and degrees per second. */
const SLIDE_SPEED = 90
const TURN_SPEED = 130

const isSame = (a: Pose, b: Pose): boolean => a.lift === b.lift && a.turnDeg === b.turnDeg

/** As a hand would do it: lift until the rib is free, turn, then let it down. */
export function poseRoute(from: Pose, to: Pose): PoseRoute {
  if (from.turnDeg === to.turnDeg) return [from, to]
  const over = [
    { lift: Math.max(from.lift, TURNING_LIFT), turnDeg: from.turnDeg },
    { lift: Math.max(to.lift, TURNING_LIFT), turnDeg: to.turnDeg },
    to,
  ]
  return [from, ...over.filter((pose, i) => !isSame(pose, over[i - 1] ?? from))]
}

const legSeconds = (from: Pose, to: Pose): number =>
  Math.max(Math.abs(to.lift - from.lift) / SLIDE_SPEED, Math.abs(to.turnDeg - from.turnDeg) / TURN_SPEED)

export const routeSeconds = (route: PoseRoute): number =>
  route.slice(1).reduce((total, pose, i) => total + legSeconds(route[i] ?? pose, pose), 0)

const ease = (share: number): number => share * share * (3 - 2 * share)

export function poseAlong(route: PoseRoute, seconds: number): Pose {
  let left = seconds
  for (const [i, to] of route.slice(1).entries()) {
    const from = route[i] ?? to
    const duration = legSeconds(from, to)
    if (left < duration) {
      const share = ease(left / duration)
      return { lift: from.lift + (to.lift - from.lift) * share, turnDeg: from.turnDeg + (to.turnDeg - from.turnDeg) * share }
    }
    left -= duration
  }
  return route.at(-1) ?? route[0]
}
