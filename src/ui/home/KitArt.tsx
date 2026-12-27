import { useId, type ReactNode } from 'react'
import kit from '../../art/kit.json'
import styles from './KitArt.module.css'

interface Shape {
  readonly fill: string
  readonly d: string
}

interface ShapesProps {
  readonly shapes: readonly Shape[]
}

const LINE_WIDTH = 0.6

/** Filled shapes, and the outlines over them. */
function Shapes({ shapes }: ShapesProps): ReactNode {
  return shapes.map(({ fill, d }) =>
    fill === 'none' ? (
      <path key={d} d={d} fill="none" stroke="#141414" strokeWidth={LINE_WIDTH} strokeLinejoin="round" strokeLinecap="round" />
    ) : (
      <path key={d} d={d} fill={fill} fillRule="evenodd" />
    ),
  )
}

/** The mount, and the carrier with its pen sliding into it as the page opens. Decorative: whatever wraps it says what it is. */
export function KitArt(): ReactNode {
  const clipId = useId()
  return (
    <svg className={styles.kit} viewBox="-20 -112 70 130" aria-hidden="true">
      <clipPath id={clipId}>
        <path d={kit.clip} clipRule="evenodd" />
      </clipPath>
      <Shapes shapes={kit.back} />
      <g className={styles.sliding}>
        <Shapes shapes={kit.behind} />
      </g>
      <g clipPath={`url(#${clipId})`}>
        <Shapes shapes={kit.front} />
      </g>
      <Shapes shapes={kit.edge} />
      <g className={styles.sliding}>
        <Shapes shapes={kit.above} />
      </g>
    </svg>
  )
}
