import { MOVE_TRAVEL, type Toolpath } from '../../../core/types'
import type { Frame } from './frame'
import { penAt, penLines, type PenLine, type PenPlace } from './timeline'

/** The part of a canvas the painter needs. */
export type PaintSurface = Pick<HTMLCanvasElement, 'width' | 'height'> & { getContext(kind: '2d'): CanvasRenderingContext2D | null }

export interface PainterInput {
  /** Moves in the air lie under the finished ink; the line being drawn lies on top. */
  readonly surfaces: Readonly<Record<'air' | 'ink' | 'live', PaintSurface>>
  readonly path: Toolpath
  readonly frame: Frame
  readonly pxPerMm: number
  readonly pixelRatio: number
  /** Width of the pen's line, mm. */
  readonly lineWidth: number
  readonly colors: { readonly ink: string; readonly air: string }
}

export interface Painter {
  /** Shows the sheet after `seconds` of motion, and says where the pen is by then. */
  readonly paint: (seconds: number) => PenPlace | null
}

/** Browsers skip a line without any length, so a dot is drawn this long, px. */
const DOT = 0.01
/** Thin lines on a small screen would fade away, px. */
const MIN_LINE_PX = 0.75
const AIR_PX = 1
const AIR_DASH = [4, 4]

function prepare(surface: PaintSurface, { frame, pxPerMm, pixelRatio }: PainterInput): CanvasRenderingContext2D {
  surface.width = Math.round(frame.width * pxPerMm * pixelRatio)
  surface.height = Math.round(frame.height * pxPerMm * pixelRatio)
  const context = surface.getContext('2d')
  if (!context) throw new Error('This browser cannot draw the preview')
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  return context
}

/**
 * Finished lines are painted once and stay, so playing the drawing costs the same on every
 * frame however large it is. Only going back in time starts the sheet over.
 */
export function createPainter(input: PainterInput): Painter {
  const { path, frame, pxPerMm, lineWidth, colors } = input
  const [air, ink, live] = [prepare(input.surfaces.air, input), prepare(input.surfaces.ink, input), prepare(input.surfaces.live, input)]
  for (const context of [ink, live]) {
    context.strokeStyle = colors.ink
    context.lineWidth = Math.max(MIN_LINE_PX, lineWidth * pxPerMm)
    context.globalCompositeOperation = 'multiply'
  }
  air.strokeStyle = colors.air
  air.lineWidth = AIR_PX
  air.setLineDash(AIR_DASH)

  const lines = penLines(path)
  const x = (value: number): number => (value - frame.minX) * pxPerMm
  const y = (value: number): number => (frame.minY + frame.height - value) * pxPerMm
  const at = (move: number, part: 0 | 1 | 2 | 3): number => path.coords[move * 4 + part] ?? 0
  const clear = (context: CanvasRenderingContext2D): void => context.clearRect(0, 0, frame.width * pxPerMm, frame.height * pxPerMm)

  /** Traces the moves up to `end`, and then on to the pen if it is still on its way. */
  const drawLine = (context: CanvasRenderingContext2D, { from, to }: PenLine, pen: PenPlace | null): void => {
    context.beginPath()
    context.moveTo(x(at(from, 0)), y(at(from, 1)))
    context.lineTo(x(at(from, 0)) + DOT, y(at(from, 1)))
    for (let move = from; move < to; move++) context.lineTo(x(at(move, 2)), y(at(move, 3)))
    if (pen) context.lineTo(x(pen.x), y(pen.y))
    context.stroke()
  }

  let inked = 0
  let flown = 0

  const paintAir = (done: number): void => {
    if (done < flown) {
      clear(air)
      flown = 0
    }
    air.beginPath()
    let isEmpty = true
    for (; flown < done; flown++) {
      if (path.kinds[flown] !== MOVE_TRAVEL) continue
      air.moveTo(x(at(flown, 0)), y(at(flown, 1)))
      air.lineTo(x(at(flown, 2)), y(at(flown, 3)))
      isEmpty = false
    }
    if (!isEmpty) air.stroke()
  }

  const paintInk = (done: number): void => {
    if ((lines[inked - 1]?.to ?? 0) > done) {
      clear(ink)
      inked = 0
    }
    for (let line = lines[inked]; line && line.to <= done; line = lines[inked]) {
      drawLine(ink, line, null)
      inked += 1
    }
  }

  const paint = (seconds: number): PenPlace | null => {
    const pen = penAt(path, seconds)
    const done = pen?.move ?? 0
    paintAir(done)
    paintInk(done)
    clear(live)
    const current = lines[inked]
    if (pen && current && current.from <= done) drawLine(live, { from: current.from, to: done }, pen)
    return pen
  }

  return { paint }
}
