import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Toolpath } from '../../../core/types'
import type { Frame } from './frame'
import { createPainter, type Painter } from './painter'
import styles from './Plot.module.css'

interface PlotProps {
  readonly path: Toolpath
  readonly frame: Frame
  readonly pxPerMm: number
  /** Width of the pen's line, mm. */
  readonly lineWidth: number
  readonly seconds: number
  readonly hasTravel: boolean
  /** Moves the picture along with the hand until the file for the new place is ready. */
  readonly transform: string | null
}

/** Sharper than this only costs memory. */
const MAX_PIXEL_RATIO = 3

/** What the finished file makes the pen do, up to a moment in time. */
export function Plot({ path, frame, pxPerMm, lineWidth, seconds, hasTravel, transform }: PlotProps): ReactNode {
  const air = useRef<HTMLCanvasElement>(null)
  const ink = useRef<HTMLCanvasElement>(null)
  const live = useRef<HTMLCanvasElement>(null)
  const painter = useRef<Painter | null>(null)

  useLayoutEffect(() => {
    if (!air.current || !ink.current || !live.current) return
    const style = getComputedStyle(ink.current)
    painter.current = createPainter({
      surfaces: { air: air.current, ink: ink.current, live: live.current },
      path,
      frame,
      pxPerMm,
      pixelRatio: Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio),
      lineWidth,
      colors: { ink: style.getPropertyValue('--color-accent'), air: style.getPropertyValue('--color-muted') },
    })
  }, [path, frame, pxPerMm, lineWidth])

  useLayoutEffect(() => void painter.current?.paint(seconds), [path, frame, pxPerMm, lineWidth, seconds])

  return (
    <div className={styles.plot} style={{ transform: transform ?? 'none' }} aria-hidden="true">
      <canvas ref={air} className={styles.layer} hidden={!hasTravel} />
      <canvas ref={ink} className={styles.layer} />
      <canvas ref={live} className={styles.layer} />
    </div>
  )
}
