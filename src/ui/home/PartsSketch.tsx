import type { ReactNode } from 'react'
import type { Pose } from '../../scene/assembly'
import { raised } from '../../scene/sideView'
import { SideView } from '../shared/SideView'
import styles from './PartsSketch.module.css'

interface PartsSketchProps {
  readonly pose: Pose
}

/** Millimetres around the pen's tip: enough for the carrier out of its sleeve. */
const FROM_X = -48
const WIDTH = 150
const BELOW = 6
const TALLEST = 244

/** The parts from their side, for a browser that cannot show the model. */
export function PartsSketch({ pose }: PartsSketchProps): ReactNode {
  return (
    <svg className={styles.sketch} viewBox={`${FROM_X} ${-TALLEST} ${WIDTH} ${TALLEST + BELOW}`} aria-hidden="true">
      <g transform="scale(1 -1)">
        <SideView placement={{ ...raised(0), slide: pose.lift }} isParked={pose.turnDeg !== 0} />
      </g>
    </svg>
  )
}
