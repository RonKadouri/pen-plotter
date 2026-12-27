import { useId, useState, type ReactNode } from 'react'
import { site } from '../../i18n/site'
import { LEAN_DEG } from '../../scene/assembly'
import { pressed, tailLength } from '../../scene/sideView'
import { SideView } from '../shared/SideView'
import { Slider } from '../shared/Slider'
import { Switch } from '../shared/Switch'
import styles from './LeanSection.module.css'
import { Section } from './Section'

/** From touching the paper at 12 mm down to drawing at 10. */
const LARGEST_PRESS = 2
const PRESS_STEP = 0.1
const LINE_WIDTH = 0.4

/** Millimetres. The dial stands on the paper's edge, around the point the line should start from. */
const RADIUS = 30
const TICK = 1.4
const LONG_TICK = 2.6
const TICK_EVERY_DEG = 10
const LONG_TICK_EVERY_DEG = 30
const HALF_TURN_DEG = 180
const MARGIN = 5

const at = (degrees: number, radius: number): string => {
  const angle = (degrees * Math.PI) / HALF_TURN_DEG
  return `${(radius * Math.sin(angle)).toFixed(3)} ${(radius * Math.cos(angle)).toFixed(3)}`
}

const TICKS = Array.from({ length: HALF_TURN_DEG / TICK_EVERY_DEG + 1 }, (_, i) => i * TICK_EVERY_DEG - HALF_TURN_DEG / 2)
  .map((degrees) => `M${at(degrees, RADIUS)}L${at(degrees, RADIUS + (degrees % LONG_TICK_EVERY_DEG === 0 ? LONG_TICK : TICK))}`)
  .join('')
const ARC = `M${at(-HALF_TURN_DEG / 2, RADIUS)}A${RADIUS} ${RADIUS} 0 0 0 ${at(HALF_TURN_DEG / 2, RADIUS)}`
const WEDGE = `M0 0L${at(0, RADIUS)}A${RADIUS} ${RADIUS} 0 0 0 ${at(LEAN_DEG, RADIUS)}Z`

interface DialProps {
  readonly press: number
  readonly isCorrected: boolean
}

/** The pen's tip from its side, in half a circle of degrees, and the tail it leaves on the paper. */
function Dial({ press, isCorrected }: DialProps): ReactNode {
  const clipId = useId()
  return (
    <svg className={styles.dial} viewBox={`${-RADIUS - MARGIN} ${-RADIUS - MARGIN} ${2 * (RADIUS + MARGIN)} ${RADIUS + MARGIN + 1}`} role="img" aria-label={site.lean.scene}>
      <clipPath id={clipId}>
        <path d={`${ARC}V-1H${-RADIUS}Z`} />
      </clipPath>
      <g transform="scale(1 -1)">
        <path className={styles.wedge} d={WEDGE} />
        <path className={styles.rule} d={`${TICKS}${ARC}M0 0V${RADIUS + LONG_TICK}`} />
        <g clipPath={`url(#${clipId})`}>
          <SideView placement={pressed(press, isCorrected)} hasMount={false} />
        </g>
        <path className={styles.paper} d={`M${-RADIUS - MARGIN} 0H${RADIUS + MARGIN}`} />
        {/* A pen that stays on its point still leaves a dot there, as wide as its line. */}
        <rect className={styles.ink} x={-LINE_WIDTH / 2} y={-LINE_WIDTH * 2} width={tailLength(press, isCorrected) + LINE_WIDTH} height={LINE_WIDTH * 2} />
      </g>
    </svg>
  )
}

export function LeanSection(): ReactNode {
  const { lean, parts } = site
  const pressId = useId()
  const [press, setPress] = useState(LARGEST_PRESS)
  const [isCorrected, setIsCorrected] = useState(false)
  const tail = tailLength(press, isCorrected)

  return (
    <Section
      id="lean"
      title={
        <>
          {lean.title} <span className={styles.angle}>{lean.angle}</span>
        </>
      }
      className={styles.layout}
    >
      <Dial press={press} isCorrected={isCorrected} />
      <p className={styles.body}>{lean.body}</p>
      <div className={styles.controls}>
        <div className={styles.press}>
          <label htmlFor={pressId}>{lean.press}</label>
          <span className={styles.value}>{parts.height(press.toFixed(1))}</span>
          <Slider id={pressId} value={press} min={0} max={LARGEST_PRESS} step={PRESS_STEP} valueText={parts.height(press.toFixed(1))} onChange={setPress} />
        </div>
        <Switch label={lean.correction} isOn={isCorrected} onChange={setIsCorrected} />
      </div>
      <p className={styles.result} aria-live="polite">
        <span className={styles.tail}>{parts.height(tail.toFixed(2))}</span>
        <span>{tail > 0 ? lean.tail : lean.held}</span>
      </p>
    </Section>
  )
}
