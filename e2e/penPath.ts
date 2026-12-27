/**
 * Where the pen goes in a finished file, worked out from the formula in the plotter's
 * specification and from nothing in the software itself.
 */
export interface PenLine {
  /** Millimetres on the bed, from its front-left corner. */
  readonly points: readonly (readonly [x: number, y: number])[]
}

const DRAW_Z = 10
const CONTACT_Z = 12
const OFFSET_Y = 15
const LEAN = Math.tan((20 * Math.PI) / 180)

const valueOf = (line: string, axis: string): number | null => {
  const match = new RegExp(`\\s${axis}(-?[\\d.]+)`).exec(line)
  return match ? Number(match[1]) : null
}

/** The lines drawn on the paper. `raisedBy` is for a dry run, which does the same in the air. */
export function drawnLines(gcode: string, raisedBy = 0): readonly PenLine[] {
  const drawZ = DRAW_Z + raisedBy
  const offset = OFFSET_Y + Math.max(0, CONTACT_Z + raisedBy - drawZ) * LEAN
  const lines: (readonly [number, number])[][] = []
  let [x, y, z] = [0, 0, Number.POSITIVE_INFINITY]
  for (const raw of gcode.split('\n')) {
    const line = raw.split(';')[0] ?? ''
    if (!/^G[01]\s/.test(line)) continue
    const wasDown = z === drawZ
    ;[x, y, z] = [valueOf(line, 'X') ?? x, valueOf(line, 'Y') ?? y, valueOf(line, 'Z') ?? z]
    if (z !== drawZ) continue
    if (!wasDown) lines.push([])
    lines.at(-1)?.push([x, y - offset])
  }
  return lines.map((points) => ({ points }))
}

export interface Extent {
  readonly width: number
  readonly height: number
  readonly left: number
  readonly front: number
}

export function extentOf(lines: readonly PenLine[]): Extent {
  const points = lines.flatMap((line) => line.points)
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)]
  const [left, front] = [Math.min(...xs), Math.min(...ys)]
  return { left, front, width: Math.max(...xs) - left, height: Math.max(...ys) - front }
}
