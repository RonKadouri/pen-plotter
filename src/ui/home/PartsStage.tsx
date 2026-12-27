import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import type { Pose } from '../../scene/assembly'
import { PART_NAMES, partsLabels, type PartName } from '../../scene/partsLabels'
import type { PartsFrame } from '../../scene/partsScene'
import type { Screen } from '../../scene/view'
import { PartsSketch } from './PartsSketch'
import styles from './PartsStage.module.css'
import { usePartsScene, type PartsStatus } from './usePartsScene'
import { site } from '../../i18n/site'

interface PartsStageProps {
  readonly pose: Pose
  readonly turnDeg: number
  readonly onTurn: (degrees: number) => void
  /** Says when there is a model to turn. */
  readonly onStatus: (status: PartsStatus) => void
}

export const FIRST_TURN = 38
/** Further to this side, the height would be marked on top of the nozzle. */
export const SMALLEST_TURN = -35
export const LARGEST_TURN = 75
const DEGREES_PER_PIXEL = 0.35

const clampTurn = (degrees: number): number => Math.min(LARGEST_TURN, Math.max(SMALLEST_TURN, degrees))

export function PartsStage({ pose, turnDeg, onTurn, onStatus }: PartsStageProps): ReactNode {
  const { parts } = site
  const hostRef = useRef<HTMLDivElement>(null)
  const names = useRef(new Map<PartName, HTMLElement>())
  const heightRef = useRef<HTMLDivElement>(null)
  const numberRef = useRef<HTMLSpanElement>(null)
  const drag = useRef<{ readonly x: number; readonly turnDeg: number } | null>(null)

  // Runs on every frame while the pen moves, so it writes to the page directly.
  const onFrame = useCallback(
    (frame: PartsFrame, screen: Screen) => {
      const { labels, height } = partsLabels(frame, screen)
      for (const [name, element] of names.current) {
        const { isShown, x, from, y, edge } = labels[name]
        element.style.visibility = isShown ? 'visible' : 'hidden'
        element.style.setProperty('--x', `${edge === 0 ? x : edge - x}px`)
        element.style.setProperty('--y', `${y}px`)
        element.style.setProperty('--drop', String(from - y))
      }
      const mark = heightRef.current
      if (!mark || !numberRef.current) return
      mark.style.visibility = height ? 'visible' : 'hidden'
      if (!height) return
      mark.style.setProperty('--y', `${height.top}px`)
      mark.style.setProperty('--tall', `${height.bottom - height.top}px`)
      mark.style.setProperty('--x', `${height.tip.x}px`)
      mark.style.setProperty('--tip', `${height.tip.y - height.top}px`)
      numberRef.current.textContent = parts.height(String(height.millimetres))
    },
    [parts],
  )
  const status = usePartsScene(hostRef, { pose, turnDeg, onFrame })
  useEffect(() => onStatus(status), [onStatus, status])

  const startDrag = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, turnDeg }
  }
  const moveDrag = (event: PointerEvent<HTMLDivElement>): void => {
    const from = drag.current
    if (from) onTurn(clampTurn(from.turnDeg - (event.clientX - from.x) * DEGREES_PER_PIXEL))
  }
  const endDrag = (): void => {
    drag.current = null
  }

  return (
    <div className={styles.stage} data-status={status} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
      <div ref={hostRef} className={styles.canvas} role="img" aria-label={parts.scene} />
      {status === 'unavailable' && <PartsSketch pose={pose} />}
      {PART_NAMES.map((name) => (
        <div
          key={name}
          className={name === 'carrier' ? styles.leftLabel : styles.rightLabel}
          ref={(element) => {
            if (element) names.current.set(name, element)
            else names.current.delete(name)
          }}
        >
          <span className={styles.name}>
            {parts[name]}
          </span>
        </div>
      ))}
      <div ref={heightRef} className={styles.height}>
        <span ref={numberRef} className={styles.number} />
      </div>
    </div>
  )
}
