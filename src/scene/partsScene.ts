import type { Point } from '../core/types'
import { APART, DRAWING, NOZZLE_FROM_TIP, PEN_AXIS, tipFromRim, type Pose, type Vector } from './assembly'
import type { SceneColors } from './lineMaterials'
import { loadMachine } from './machine'
import { poseAlong, poseRoute, routeSeconds, type PoseRoute } from './poseRoute'
import { createStage } from './stage'
import { createTicker } from './ticker'
import { createProjector, eyeOf, type Screen, type View } from './view'

/** Where things are on the screen after each redraw, px, so the page can label them. */
export interface PartsFrame {
  readonly mount: Point
  readonly carrier: Point
  readonly pen: Point
  readonly nozzle: Point
  readonly tip: Point
  /** Tip above the nozzle, mm. Below zero the pen is the lower of the two. */
  readonly clearance: number
}

export interface PartsScene {
  readonly show: (pose: Pose) => void
  readonly turnTo: (degrees: number) => void
  readonly resize: (screen: Screen) => void
  readonly dispose: () => void
}

export interface PartsSceneOptions {
  readonly host: HTMLElement
  readonly colors: SceneColors
  readonly screen: Screen
  readonly pose: Pose
  readonly turnDeg: number
  /** Without it the carrier jumps to its new place. */
  readonly isAnimated: boolean
  readonly onFrame: (frame: PartsFrame) => void
}

const add = (a: Vector, b: Vector): Vector => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: Vector, by: number): Vector => [a[0] * by, a[1] * by, a[2] * by]
const mix = (from: number, to: number, share: number): number => from + (to - from) * share

/** Seen from the middle of the sleeve's rim, which stays put here. */
const NOZZLE = add(tipFromRim(DRAWING), NOZZLE_FROM_TIP)
const MOUNT_LABEL: Vector = [22, 24, 22]
/** Along the pen, from its tip. */
const CARRIER_LABEL_REACH = 108
const PEN_LABEL_REACH = 134

/**
 * Together, the eye is exactly level with the nozzle's tip, so that level is one straight
 * line across the picture and the pen's height over or under it is seen as it is.
 * The whole pen is in the picture, at every angle. Apart, the eye steps back and up to keep it there.
 */
const CLOSE = { height: NOZZLE[2], distance: 420, elevationDeg: 0, levelAt: 0.8 } as const
const FAR = { height: 58, distance: 510, elevationDeg: 12, levelAt: 0.5 } as const
const APART_FROM = 22
/** A narrow picture needs more room to its sides. */
const NARROWEST = 0.92
const FOV_DEG = 30

export function viewOf(pose: Pose, turnDeg: number, { width, height }: Screen): View {
  const apart = Math.min(1, Math.max(0, (pose.lift - APART_FROM) / (APART.lift - APART_FROM)))
  const room = Math.max(1, NARROWEST / (width / height))
  return {
    target: [0, 8, mix(CLOSE.height, FAR.height, apart)],
    distance: mix(CLOSE.distance, FAR.distance, apart) * room,
    azimuthDeg: turnDeg,
    elevationDeg: mix(CLOSE.elevationDeg, FAR.elevationDeg, apart),
    fovDeg: FOV_DEG,
    offset: [0, height * (mix(CLOSE.levelAt, FAR.levelAt, apart) - 0.5)],
  }
}

export async function createPartsScene(options: PartsSceneOptions): Promise<PartsScene> {
  const { host, colors, isAnimated, onFrame } = options
  let { screen, pose, turnDeg } = options
  let route: PoseRoute = [pose]
  let clock = 0

  const machine = await loadMachine(colors, { hasNozzle: true })
  const stage = createStage(host, colors.paper, () => draw())
  stage.scene.add(machine.group)

  const draw = (): void => {
    const tip = tipFromRim(pose)
    const view = viewOf(pose, turnDeg, screen)
    machine.place(tip, pose, eyeOf(view))
    stage.draw(view)
    const project = createProjector(view, screen)
    onFrame({
      mount: project(MOUNT_LABEL),
      carrier: project(add(tip, scale(PEN_AXIS, CARRIER_LABEL_REACH))),
      pen: project(add(tip, scale(PEN_AXIS, PEN_LABEL_REACH))),
      nozzle: project(NOZZLE),
      tip: project(tip),
      clearance: tip[2] - NOZZLE[2],
    })
  }

  const ticker = createTicker(host, (seconds) => {
    clock += seconds
    pose = poseAlong(route, clock)
    draw()
    if (clock >= routeSeconds(route)) ticker.stop()
  })

  const resize = (next: Screen): void => {
    screen = next
    stage.resize(next)
    machine.resize(next)
    draw()
  }

  resize(screen)
  await stage.warmUp(viewOf(pose, turnDeg, screen))
  draw()

  return {
    show: (next) => {
      route = poseRoute(pose, next)
      clock = 0
      if (isAnimated) {
        ticker.start()
        return
      }
      pose = next
      draw()
    },
    turnTo: (degrees) => {
      turnDeg = degrees
      draw()
    },
    resize,
    dispose: () => {
      ticker.dispose()
      machine.dispose()
      stage.dispose()
    },
  }
}
