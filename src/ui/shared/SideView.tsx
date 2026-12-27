import type { ReactNode } from 'react'
import type { Point } from '../../core/types'
import { LEAN_DEG, NOZZLE_FROM_TIP, RIM_TO_TIP } from '../../scene/assembly'
import outlines from '../../scene/models/outlines.json'
import pen from '../../scene/pen.json'
import type { SidePlacement } from '../../scene/sideView'
import styles from './SideView.module.css'

interface SideViewProps {
  readonly placement: SidePlacement
  /** Off for the first run, which goes without the carrier and the pen. */
  readonly hasPen?: boolean
  /** Off for a closer look at the tip. */
  readonly hasMount?: boolean
  /** The carrier turned about the pen, to stand on the rim. */
  readonly isParked?: boolean
}

type Loop = readonly (readonly number[])[]

const toPath = (loops: readonly Loop[]): string => loops.map((loop) => `M${loop.map((point) => point.join(' ')).join('L')}Z`).join('')

const MOUNT = toPath(outlines.mount)
const CARRIER = toPath(outlines.carrier)
const CARRIER_PARKED = toPath(outlines.carrierParked)
/** Tip at the zero point, up along the pen. The same fineliner as in the 3D view. */
const mirrored = (side: Loop): string => toPath([[...side, ...side.map(([x = 0, y = 0]) => [0 - x, y]).toReversed()]])
const NEEDLE_LENGTH = 3.3
const PEN_BODY = mirrored([[pen.cornerRadius, pen.bodyFrom], [pen.cornerRadius, pen.bodyTo], [pen.endRadius, pen.length]])
const PEN_NOSE = mirrored(pen.nose.filter(([, y = 0]) => y >= NEEDLE_LENGTH))
const PEN_NEEDLE = mirrored(pen.nose.filter(([, y = 0]) => y <= NEEDLE_LENGTH))
const NOZZLE = 'M-0.5 0H0.5L3.2 4H-3.2ZM-4 4H4V7H-4ZM-3 7V12M3 7V12'

const lean = (LEAN_DEG * Math.PI) / 180
/** The middle of the sleeve's rim, seen from the pen's tip as it touches the paper. */
const RIM: Point = { x: RIM_TO_TIP * Math.sin(lean), y: RIM_TO_TIP * Math.cos(lean) }
const NOZZLE_AT: Point = { x: -NOZZLE_FROM_TIP[1], y: NOZZLE_FROM_TIP[2] }

/**
 * The machine from its side, in the product's colours: a black pen in an orange carrier,
 * behind the outline of the mount. One unit is a millimetre and up is up, so it belongs in a group that flips y.
 */
export function SideView({ placement, hasPen = true, hasMount = true, isParked = false }: SideViewProps): ReactNode {
  const { head, slide } = placement
  return (
    <g transform={`translate(${head.x} ${head.y})`}>
      {hasPen && (
        <g transform={`translate(${RIM.x} ${RIM.y}) rotate(${-LEAN_DEG}) translate(0 ${slide})`}>
          <g transform={`translate(0 ${-RIM_TO_TIP})`}>
            <path className={styles.pen} d={PEN_BODY} />
            <path className={styles.pen} d={PEN_NOSE} />
            <path className={styles.needle} d={PEN_NEEDLE} />
          </g>
          <path className={styles.carrier} d={isParked ? CARRIER_PARKED : CARRIER} />
        </g>
      )}
      {hasMount && <path className={styles.line} transform={`translate(${RIM.x} ${RIM.y})`} d={MOUNT} />}
      <path className={styles.line} transform={`translate(${NOZZLE_AT.x} ${NOZZLE_AT.y})`} d={NOZZLE} />
    </g>
  )
}
