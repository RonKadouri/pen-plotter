import { useMemo, useRef, useState, type CSSProperties, type Dispatch, type ReactNode } from 'react'
import { frameAround, offsetMatrix, toScreen, type Place } from '../../shared/plot/frame'
import { Plot } from '../../shared/plot/Plot'
import { penAt } from '../../shared/plot/timeline'
import { useSize } from '../../shared/useSize'
import type { JobReport, JobRequest } from '../jobRunner'
import { isShowingTest, type ToolAction, type ToolState } from '../state'
import { Bed } from './Bed'
import { Controls } from './Controls'
import { DrawingHandle } from './DrawingHandle'
import { EmptySheet } from './EmptySheet'
import styles from './Stage.module.css'
import { usePlayback } from './usePlayback'
import { toolText } from '../../../i18n/tool'

interface StageProps {
  readonly state: ToolState
  readonly dispatch: Dispatch<ToolAction>
  readonly report: JobReport
  readonly isDropping: boolean
  readonly onFile: (file: File) => void
}

const placeOf = (request: JobRequest): Place => (request.kind === 'drawing' ? request.input : request)

/** The bed to scale, with what the finished file will really draw on it. */
export function Stage({ state, dispatch, report, isDropping, onFile }: StageProps): ReactNode {
  const text = toolText.stage
  const { drawing, paper, placement, saved } = state
  const isTest = isShowingTest(state)
  const { profile } = saved
  const { result } = report
  const path = result?.output.toolpath ?? null
  const playback = usePlayback(path?.stats.seconds ?? 0)
  const [hasTravel, setHasTravel] = useState(true)

  const room = useRef<HTMLDivElement>(null)
  const { width, height } = useSize(room)
  const frame = useMemo(() => frameAround(profile.bed, paper), [profile.bed, paper])
  const pxPerMm = Math.min(width / frame.width, height / frame.height)
  const isLaidOut = pxPerMm > 0

  const pen = path && !playback.isAtEnd ? penAt(path, playback.seconds) : null
  const penPlace = pen && toScreen(frame, pxPerMm, pen)
  const corner = toScreen(frame, pxPerMm, { x: paper.originX, y: paper.originY + paper.height })
  const isEmpty = !drawing && !isTest
  const scale: CSSProperties & Record<'--px-per-mm', number> = { '--px-per-mm': pxPerMm, width: frame.width * pxPerMm, height: frame.height * pxPerMm }

  return (
    <section className={styles.stage} aria-label={text.label}>
      <div ref={room} className={styles.room}>
        {isLaidOut && (
          <div className={styles.view} style={scale}>
            <Bed frame={frame} profile={profile} paper={paper} />
            {result && path && (
              <Plot
                path={path}
                frame={frame}
                pxPerMm={pxPerMm}
                lineWidth={profile.lineWidth}
                seconds={playback.seconds}
                hasTravel={hasTravel}
                transform={offsetMatrix(frame, pxPerMm, placeOf(result.request), { paper, placement })}
              />
            )}
            {penPlace && <span className={styles.pen} style={{ transform: `translate(${penPlace.x}px, ${penPlace.y}px)` }} aria-hidden="true" />}
            {drawing && !isTest && (
              <DrawingHandle bounds={drawing.bounds} paper={paper} placement={placement} frame={frame} pxPerMm={pxPerMm} onPlace={(next) => dispatch({ type: 'place', placement: next })} />
            )}
            {(isEmpty || isDropping) && (
              <div className={styles.sheet} style={{ left: corner.x, top: corner.y, width: paper.width * pxPerMm, height: paper.height * pxPerMm }} data-dropping={isDropping || undefined}>
                <EmptySheet isDropping={isDropping} onFile={onFile} />
              </div>
            )}
          </div>
        )}
      </div>
      <p className={styles.front}>{text.front}</p>
      <Controls stats={path?.stats ?? null} playback={playback} hasTravel={hasTravel} onTravel={setHasTravel} />
    </section>
  )
}
