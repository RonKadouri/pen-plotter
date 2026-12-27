import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { Paper, Placement, Point } from '../../../core/types'
import type { InkBox } from '../../../geometry/hull'
import { placedBounds } from '../../../geometry/placement'
import { toScreen, type Frame } from '../../shared/plot/frame'
import styles from './DrawingHandle.module.css'
import { toolText } from '../../../i18n/tool'

interface DrawingHandleProps {
  readonly bounds: InkBox
  readonly paper: Paper
  readonly placement: Placement
  readonly frame: Frame
  readonly pxPerMm: number
  readonly onPlace: (placement: Placement) => void
}

/** Small drawings still get something to hold, px. */
const MIN_SIDE = 44
/** Crop marks: how far from the corner they start, and where they end, px. */
const MARK_FROM = 6
const MARK_TO = 20
const STEP = 1
const BIG_STEP = 10
/** Dragging lands on tenths of a millimetre. */
const FINEST = 10

const ARROWS: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
}

const round = (value: number): number => Math.round(value * FINEST) / FINEST

const moved = (placement: Placement, by: Point): Placement => ({ ...placement, centerX: round(placement.centerX + by.x), centerY: round(placement.centerY + by.y) })

const cropMarks = (width: number, height: number): string =>
  [
    [0, 0, -1, -1],
    [width, 0, 1, -1],
    [width, height, 1, 1],
    [0, height, -1, 1],
  ]
    .map(([x = 0, y = 0, outX = 0, outY = 0]) => `M${x + outX * MARK_FROM} ${y}H${x + outX * MARK_TO}M${x} ${y + outY * MARK_FROM}V${y + outY * MARK_TO}`)
    .join('')

/** Crop marks around the drawing. It moves by dragging or with the arrow keys. */
export function DrawingHandle({ bounds, paper, placement, frame, pxPerMm, onPlace }: DrawingHandleProps): ReactNode {
  const text = toolText.stage
  const drag = useRef<{ readonly from: Point; readonly placement: Placement } | null>(null)

  const { minX, minY, maxX, maxY } = placedBounds(bounds, placement)
  const { x: left, y: top } = toScreen(frame, pxPerMm, { x: paper.originX + minX, y: paper.originY + maxY })
  const [width, height] = [(maxX - minX) * pxPerMm, (maxY - minY) * pxPerMm]
  const [padX, padY] = [Math.max(0, MIN_SIDE - width) / 2, Math.max(0, MIN_SIDE - height) / 2]

  const start = (event: PointerEvent<HTMLDivElement>): void => {
    // On a touch screen the first tap selects, so a finger can still scroll past the drawing.
    if (event.button !== 0 || (event.pointerType === 'touch' && document.activeElement !== event.currentTarget)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { from: { x: event.clientX, y: event.clientY }, placement }
  }
  const move = (event: PointerEvent): void => {
    if (!drag.current) return
    const { from, placement: started } = drag.current
    onPlace(moved(started, { x: (event.clientX - from.x) / pxPerMm, y: (from.y - event.clientY) / pxPerMm }))
  }
  const stop = (): void => {
    drag.current = null
  }
  const nudge = (event: KeyboardEvent): void => {
    const way = ARROWS[event.key]
    if (!way) return
    event.preventDefault()
    const step = event.shiftKey ? BIG_STEP : STEP
    onPlace(moved(placement, { x: way.x * step, y: way.y * step }))
  }

  return (
    <div
      className={styles.handle}
      style={{ left: left - padX, top: top - padY, width: width + padX * 2, height: height + padY * 2 }}
      role="application"
      aria-label={text.drawing}
      tabIndex={0}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={nudge}
    >
      <svg className={styles.marks} style={{ left: padX, top: padY }} aria-hidden="true">
        <path d={cropMarks(width, height)} />
      </svg>
    </div>
  )
}
