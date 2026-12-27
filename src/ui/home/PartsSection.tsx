import { useState, type ReactNode } from 'react'
import { site } from '../../i18n/site'
import { APART, DRAWING, PARKED, type Pose } from '../../scene/assembly'
import { Arrow } from '../shared/Arrow'
import { Knob } from './Knob'
import styles from './PartsSection.module.css'
import { FIRST_TURN, LARGEST_TURN, PartsStage, SMALLEST_TURN } from './PartsStage'
import type { PartsStatus } from './usePartsScene'

const POSITIONS = ['apart', 'parked', 'drawing'] as const
type Position = (typeof POSITIONS)[number]

const POSES: Readonly<Record<Position, Pose>> = { apart: APART, parked: PARKED, drawing: DRAWING }

const stepFrom = (position: Position, by: number): Position => {
  const at = POSITIONS.indexOf(position) + by + POSITIONS.length
  return POSITIONS[at % POSITIONS.length] ?? position
}

/** The parts as a small device: arrows for the position, a knob that turns the model and the height in large. */
export function PartsSection(): ReactNode {
  const { parts } = site
  const [position, setPosition] = useState<Position>('drawing')
  const [turnDeg, setTurnDeg] = useState(FIRST_TURN)
  const [status, setStatus] = useState<PartsStatus>('loading')
  const text = { apart: parts.apartText, parked: parts.parkedText, drawing: parts.drawingText }[position]
  const mark = { apart: parts.apartMark, parked: parts.parkedMark, drawing: parts.drawingMark }[position]
  return (
    <section id="parts" className={styles.section} aria-labelledby="parts-title" tabIndex={-1}>
      <div className="container">
        <div className={styles.device}>
          <div className={styles.head}>
            <h2 id="parts-title" className="title">
              {parts.title}
            </h2>
          </div>
          <div className={styles.turn}>
            <Knob label={parts.turn} valueText={parts.degrees(String(Math.round(turnDeg)))} value={turnDeg} min={SMALLEST_TURN} max={LARGEST_TURN} onChange={setTurnDeg} isDisabled={status !== 'ready'} />
          </div>
          <div className={styles.shut} aria-hidden="true" />
          <div className={styles.figures}>
            <p className={styles.number}>{mark.value}</p>
            <p className={styles.unit}>{mark.unit}</p>
            <p className={styles.what}>{mark.name}</p>
          </div>
          <div className={styles.main}>
            <div className={styles.position} role="group" aria-label={parts.position}>
              <button type="button" aria-label={parts.previous} onClick={() => setPosition(stepFrom(position, -1))}>
                <Arrow to="left" />
              </button>
              <p aria-live="polite">
                {parts.now} <span className={styles.name}>{parts[position]}</span>
              </p>
              <button type="button" aria-label={parts.next} onClick={() => setPosition(stepFrom(position, 1))}>
                <Arrow />
              </button>
            </div>
            <PartsStage pose={POSES[position]} turnDeg={turnDeg} onTurn={setTurnDeg} onStatus={setStatus} />
            <p className={styles.text}>{text}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
