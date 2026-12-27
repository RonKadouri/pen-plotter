import { memo, useId, type ReactNode } from 'react'
import type { Bounds, Paper, Profile } from '../../../core/types'
import { drawingArea } from '../../../geometry'
import type { Frame } from '../../shared/plot/frame'
import styles from './Bed.module.css'
import { toolText } from '../../../i18n/tool'

interface BedProps {
  readonly frame: Frame
  readonly profile: Profile
  readonly paper: Paper
}

const TICK_EVERY = 10
const LONG_TICK_EVERY = 50
const TICK = 1.6
const LONG_TICK = 4
/** A strip narrower than this has no room for its label, mm. */
const LABEL_ROOM = 9

const marks = (length: number): readonly number[] => Array.from({ length: Math.floor(length / TICK_EVERY) + 1 }, (_, i) => i * TICK_EVERY)
const tickLength = (at: number): number => (at % LONG_TICK_EVERY === 0 ? LONG_TICK : TICK)

const box = ({ minX, minY, maxX, maxY }: Bounds): string => `M${minX} ${minY}H${maxX}V${maxY}H${minX}Z`

/** The plate, its scale, the strip the pen cannot reach and the sheet, all in millimetres. */
export const Bed = memo(function Bed({ frame, profile, paper }: BedProps): ReactNode {
  const text = toolText.stage
  const hatching = useId()
  const { bed } = profile
  const plate: Bounds = { minX: 0, minY: 0, maxX: bed.x, maxY: bed.y }
  const reach = drawingArea(profile, { width: bed.x, height: bed.y, originX: 0, originY: 0 })
  const ticks = [...marks(bed.x).map((x) => `M${x} 0V${-tickLength(x)}`), ...marks(bed.y).map((y) => `M0 ${y}H${-tickLength(y)}`)].join('')
  const strip = reach ? bed.y - reach.maxY : 0
  const top = frame.minY + frame.height

  return (
    <svg className={styles.bed} viewBox={`0 0 ${frame.width} ${frame.height}`} role="img" aria-label={text.scene}>
      <defs>
        <pattern id={hatching} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path className={styles.hatching} d="M0 0V3" />
        </pattern>
      </defs>
      {/* The bed's y runs away from the person, the screen's runs down. */}
      <g transform={`matrix(1 0 0 -1 ${-frame.minX} ${top})`}>
        <path className={styles.plate} d={box(plate)} />
        <path className={styles.ticks} d={ticks} />
        <path className={styles.sheet} d={box({ minX: paper.originX, minY: paper.originY, maxX: paper.originX + paper.width, maxY: paper.originY + paper.height })} />
        <path fill={`url(#${hatching})`} fillRule="evenodd" d={reach ? box(plate) + box(reach) : box(plate)} />
      </g>
      {strip >= LABEL_ROOM && (
        <text className={styles.label} x={bed.x / 2 - frame.minX} y={top - bed.y + strip / 2}>
          {text.outOfReach}
        </text>
      )}
    </svg>
  )
})
