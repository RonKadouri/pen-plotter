import type { GrayImage, HatchOptions, Placement, Point, Stroke } from '../../core/types'
import { createPlacement } from '../../geometry/placement'
import { imageBounds, limitSize } from './gray'

/**
 * Of eight neighbouring lines, the first is drawn from the lightest grey on, the fifth from the next darker
 * one and so on. This order (the bits of 0 to 7 reversed) keeps whatever is drawn evenly spread.
 */
const RANKS = [0, 4, 2, 6, 1, 5, 3, 7]
/** Gaps and pieces shorter than this, mm, would only make the pen hop. */
const SHORTEST_PIECE = 1
/** Lines closer than this, mm, would only soak the paper. */
const FINEST_SPACING = 0.05
const WHITE = 255
/** Blending between pixels half a spacing wide averages over about one spacing. */
const PIXELS_PER_SPACING = 2
const SAMPLES_PER_PIXEL = 2
/** A line this close to parallel with the picture's border never gets to it. */
const PARALLEL = 1e-9

/** The picture with as many pixels as the lines on the paper can show, so that grain does not chop them up. */
interface Tones {
  readonly width: number
  readonly height: number
  /** 0 is bare paper, 1 is as dark as it gets. */
  readonly darkness: Float32Array
}

/** A straight way over the picture, in pixels of `Tones`: where it is after 0 mm and how far 1 mm on paper takes it. */
interface Walk {
  readonly start: Point
  readonly step: Point
}

/** A stretch of a line, in mm along it. */
interface Span {
  readonly from: number
  readonly to: number
}

/**
 * Shades a photo with parallel lines on the paper. The darker the picture, the more of the lines are drawn:
 * all of them on black, every second one on mid grey, none on white.
 */
export function hatchTone(
  image: GrayImage,
  placement: Placement,
  hatch: HatchOptions,
  invert: boolean,
): readonly Stroke[] {
  checkSettings(placement, hatch)
  const box = imageBounds(image)
  const spacings = (Math.max(box.maxX, box.maxY) * placement.scale) / hatch.spacing
  const tones = tonesOf(limitSize(image, Math.max(1, Math.round(spacings * PIXELS_PER_SPACING))), invert)
  const { toDrawing } = createPlacement(box, placement)
  const toTones = (point: Point): Point => {
    const { x, y } = toDrawing(point)
    return { x: (x / box.maxX) * tones.width, y: (y / box.maxY) * tones.height }
  }

  const angle = (hatch.angleDeg * Math.PI) / 180
  const along = { x: Math.cos(angle), y: Math.sin(angle) }
  const outermost = Math.floor((Math.hypot(box.maxX, box.maxY) * placement.scale) / 2 / hatch.spacing)
  const strokes: Stroke[] = []
  for (let line = -outermost; line <= outermost; line++) {
    const aside = line * hatch.spacing
    const pointAt = (far: number): Point => ({
      x: placement.centerX + along.x * far - along.y * aside,
      y: placement.centerY + along.y * far + along.x * aside,
    })
    const [start, next] = [toTones(pointAt(0)), toTones(pointAt(1))]
    const walk = { start, step: { x: next.x - start.x, y: next.y - start.y } }
    for (const { from, to } of withoutHops(darkSpans(tones, walk, levelOf(line)))) {
      strokes.push({ points: [pointAt(from), pointAt(to)], closed: false, pen: 0 })
    }
  }
  return strokes
}

function checkSettings({ scale, rotationDeg, centerX, centerY }: Placement, { angleDeg, spacing }: HatchOptions): void {
  if (!(spacing >= FINEST_SPACING && spacing < Infinity)) {
    throw new RangeError(`The line spacing must be at least ${FINEST_SPACING} mm, got ${spacing}`)
  }
  if (!(scale > 0 && scale < Infinity)) throw new RangeError(`The scale must be above 0, got ${scale}`)
  const others = [rotationDeg, centerX, centerY, angleDeg]
  if (!others.every(Number.isFinite)) throw new RangeError(`Angles and position must be numbers, got ${others.join(', ')}`)
}

function tonesOf({ width, height, data }: GrayImage, invert: boolean): Tones {
  return { width, height, darkness: Float32Array.from(data, (grey) => (invert ? grey : WHITE - grey) / WHITE) }
}

/** The darkness from which on a line is drawn: halfway between one line less and this one. */
function levelOf(line: number): number {
  const place = ((line % RANKS.length) + RANKS.length) % RANKS.length
  return (RANKS[place] + 0.5) / RANKS.length
}

function darkSpans(tones: Tones, walk: Walk, level: number): readonly Span[] {
  const { from, to } = overPicture(walk, tones)
  if (to <= from) return []
  const { start, step } = walk
  const excessAt = (far: number): number => darknessAt(tones, start.x + step.x * far, start.y + step.y * far) - level

  const pixels = (to - from) * Math.max(Math.abs(step.x), Math.abs(step.y))
  const count = Math.ceil(pixels * SAMPLES_PER_PIXEL)
  const spans: Span[] = []
  let before = excessAt(from)
  let begin = from
  for (let i = 1; i <= count; i++) {
    const far = from + ((to - from) * i) / count
    const excess = excessAt(far)
    if (excess > 0 !== before > 0) {
      const edge = far - ((to - from) / count) * (excess / (excess - before))
      if (excess > 0) begin = edge
      else spans.push({ from: begin, to: edge })
    }
    before = excess
  }
  return before > 0 ? [...spans, { from: begin, to }] : spans
}

/** The part of a way that lies over the picture. Ends before it begins when it passes by. */
function overPicture({ start, step }: Walk, { width, height }: Tones): Span {
  const [across, down] = [within(start.x, step.x, width), within(start.y, step.y, height)]
  return { from: Math.max(across.from, down.from), to: Math.min(across.to, down.to) }
}

function within(start: number, step: number, size: number): Span {
  if (Math.abs(step) < PARALLEL) {
    const isInside = start >= 0 && start <= size
    return isInside ? { from: -Infinity, to: Infinity } : { from: Infinity, to: -Infinity }
  }
  const [toStart, toEnd] = [-start / step, (size - start) / step]
  return { from: Math.min(toStart, toEnd), to: Math.max(toStart, toEnd) }
}

/** Blended from the four nearest pixels. */
function darknessAt({ width, height, darkness }: Tones, x: number, y: number): number {
  const column = Math.min(width - 1, Math.max(0, x - 0.5))
  const row = Math.min(height - 1, Math.max(0, y - 0.5))
  const [left, top] = [Math.floor(column), Math.floor(row)]
  const right = Math.min(width - 1, left + 1)
  const bottom = Math.min(height - 1, top + 1)
  const [shareRight, shareBottom] = [column - left, row - top]
  const above = darkness[top * width + left] * (1 - shareRight) + darkness[top * width + right] * shareRight
  const below = darkness[bottom * width + left] * (1 - shareRight) + darkness[bottom * width + right] * shareRight
  return above * (1 - shareBottom) + below * shareBottom
}

/** Draws through short gaps first, so that what is left of a line in fine detail holds together. */
function withoutHops(spans: readonly Span[]): readonly Span[] {
  const pieces: Span[] = []
  for (const span of spans) {
    const last = pieces[pieces.length - 1]
    if (last && span.from - last.to < SHORTEST_PIECE) pieces[pieces.length - 1] = { from: last.from, to: span.to }
    else pieces.push(span)
  }
  return pieces.filter(({ from, to }) => to - from >= SHORTEST_PIECE)
}
