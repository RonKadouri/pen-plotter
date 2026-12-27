import type { PrinterId } from './printers'

/**
 * The shapes every module shares. They follow the plotter spec, with the import
 * and toolpath types the spec leaves open.
 */

/** A point on the paper in millimetres. Origin: front-left corner, x to the right, y away from you. */
export type Point = { readonly x: number; readonly y: number }

/** One uninterrupted pen line. A single point is an intentional dot. */
export type Stroke = {
  readonly points: readonly Point[]
  /** True when the pen returns to the first point. The first point is not repeated at the end. */
  readonly closed: boolean
  /** Reserved for colour changes. Always 0 in this version. */
  readonly pen: number
}

export type Profile = {
  /** Sets the farthest the nozzle may go, whatever `bed` says. */
  readonly printer: PrinterId
  readonly bed: { readonly x: number; readonly y: number }
  /** Where the pen touches relative to the nozzle: x to the right, y towards the front. */
  readonly penOffset: { readonly x: number; readonly y: number }
  /** Nozzle height at which the tip first touches the paper. Every other height follows from it, see `heightsOf`. */
  readonly contactZ: number
  readonly leanDeg: number
  readonly lineWidth: number
  /** mm per second. */
  readonly drawSpeed: number
  /** mm per second. */
  readonly travelSpeed: number
  readonly startTemplate: string
  readonly endTemplate: string
}

/** The sheet and where its front-left corner sits on the bed. */
export type Paper = {
  readonly width: number
  readonly height: number
  readonly originX: number
  readonly originY: number
}

export type Job = {
  readonly paper: Paper
  /** In drawing order. */
  readonly strokes: readonly Stroke[]
  readonly profile: Profile
}

/** `message` is a plain English sentence; the interface translates `code` with `values`. */
export type Violation = {
  /** 1 to 13, as numbered in the spec. */
  readonly rule: number
  /** 1-based line in the file. 0 when the problem is something missing from the whole file. */
  readonly line: number
  readonly message: string
  readonly code: string
  readonly values: Readonly<Record<string, string | number>>
}

/* ---------- Import ---------- */

export type FillRule = 'nonzero' | 'evenodd'

export type Segment =
  | { readonly kind: 'line'; readonly to: Point }
  | { readonly kind: 'cubic'; readonly c1: Point; readonly c2: Point; readonly to: Point }

export type SubPath = {
  readonly start: Point
  readonly segments: readonly Segment[]
  readonly closed: boolean
}

/** One drawable element in millimetres, y pointing DOWN as in SVG. The page fit flips it. */
export type Shape = {
  readonly subPaths: readonly SubPath[]
  /** Null when the element has no fill, so hatching skips it. */
  readonly fill: FillRule | null
  /** The filled area where `subPaths` do not go around it, because its edge is cut off or not drawn. */
  readonly area?: readonly SubPath[]
  /** The rule for the area where it hides what was drawn before, or null when that shows through. Missing when it is `fill`. */
  readonly cover?: FillRule | null
}

/** `code` names what happened, `detail` the element or attribute, `count` how many times. */
export type ImportWarning = {
  readonly code: string
  readonly detail: string
  readonly count: number
}

/** What every kind of input becomes. */
export type Drawing = {
  readonly name: string
  readonly shapes: readonly Shape[]
  readonly warnings: readonly ImportWarning[]
}

/** 8-bit greyscale, row by row from the top-left. 0 is black, 255 is white. */
export type GrayImage = {
  readonly width: number
  readonly height: number
  readonly data: Uint8Array
}

/* ---------- Placement ---------- */

/** Where the drawing sits. Size and centre refer to the ink's own bounding box, not the file's page. */
export type Placement = {
  /** 1 keeps the file's own millimetres. */
  readonly scale: number
  /** Clockwise, seen from above with the front of the printer at the bottom. */
  readonly rotationDeg: number
  readonly centerX: number
  readonly centerY: number
}

export type HatchOptions = {
  /** Counter-clockwise from the paper's x axis. */
  readonly angleDeg: number
  /** Distance between neighbouring lines, mm. */
  readonly spacing: number
}

export type Bounds = {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

/* ---------- Toolpath, read back from the finished file ---------- */

export const MOVE_TRAVEL = 0
export const MOVE_DRAW = 1
export const MOVE_VERTICAL = 2

export type ToolpathStats = {
  /** Times the pen goes down and draws. */
  readonly strokes: number
  /** Times the pen comes back up off the paper. */
  readonly lifts: number
  readonly drawLength: number
  readonly travelLength: number
  /** Motion only: homing and the pause are not counted. */
  readonly seconds: number
}

/** Flat arrays, so a large drawing crosses from the worker without being copied object by object. */
export type Toolpath = {
  readonly count: number
  /** x0, y0, x1, y1 of the pen TIP on the bed for each move, mm. */
  readonly coords: Float32Array
  /** MOVE_TRAVEL, MOVE_DRAW or MOVE_VERTICAL for each move. */
  readonly kinds: Uint8Array
  /** 1-based line of the file for each move. */
  readonly lines: Uint32Array
  /** Seconds from the first move to the end of each move. */
  readonly endTimes: Float32Array
  readonly stats: ToolpathStats
}
