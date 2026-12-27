import type { ReactNode } from 'react'
import styles from './Knob.module.css'

interface KnobProps {
  readonly label: string
  readonly valueText: string
  /** Also the knob's own turn, in degrees. */
  readonly value: number
  readonly min: number
  readonly max: number
  readonly onChange: (value: number) => void
  readonly isDisabled: boolean
}

/** Units of the drawing, which is as wide as twice `EDGE`. */
const EDGE = 50
const DISC = 35
const SCALE = 41
const TICK = 4
const LONG_TICK = 8
const TICK_EVERY_DEG = 5
const LONG_TICK_EVERY_DEG = 15
const HALF_TURN_DEG = 180

/** A point on a circle around the middle, 0 at the top and on to the right. */
const at = (degrees: number, radius: number): string => {
  const angle = (degrees * Math.PI) / HALF_TURN_DEG
  return `${(radius * Math.sin(angle)).toFixed(2)} ${(-radius * Math.cos(angle)).toFixed(2)}`
}

/** A tick for every step the knob can reach, so the scale ends where the knob does. */
const ticksOf = (min: number, max: number): string =>
  Array.from({ length: Math.floor((max - min) / TICK_EVERY_DEG) + 1 }, (_, i) => min + i * TICK_EVERY_DEG)
    .map((degrees) => `M${at(degrees, SCALE)}L${at(degrees, SCALE + (degrees % LONG_TICK_EVERY_DEG === 0 ? LONG_TICK : TICK))}`)
    .join('')

/** A slider drawn as a dial: drag it sideways, or use the arrow keys. */
export function Knob({ label, valueText, value, min, max, onChange, isDisabled }: KnobProps): ReactNode {
  return (
    <label className={styles.knob}>
      <svg className={styles.dial} viewBox={`${-EDGE} ${-EDGE} ${2 * EDGE} ${EDGE + DISC}`} aria-hidden="true">
        <path className={styles.scale} d={ticksOf(min, max)} />
        <circle className={styles.disc} r={DISC} />
        <path className={styles.pointer} d={`M0 0V${-EDGE}`} transform={`rotate(${value})`} />
      </svg>
      <span className={styles.words}>
        <span>{label}</span>
        <span className={styles.value} aria-hidden="true">
          {valueText}
        </span>
      </span>
      <input type="range" className={styles.input} min={min} max={max} value={value} aria-valuetext={valueText} disabled={isDisabled} onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
    </label>
  )
}
