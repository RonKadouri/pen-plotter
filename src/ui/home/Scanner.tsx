import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { DEFAULT_PROFILE } from '../../core/profile'
import type { Toolpath } from '../../core/types'
import type { Frame } from '../shared/plot/frame'
import { Plot } from '../shared/plot/Plot'
import { Slider } from '../shared/Slider'
import { useIsNear } from '../shared/useIsNear'
import { useSize } from '../shared/useSize'
import { SAMPLE_HEIGHT, SAMPLE_SHEET, SAMPLE_URLS, SAMPLE_WIDTH, samplePath, type SampleId } from './samplePictures'
import styles from './Scanner.module.css'
import { useSweep } from './useSweep'
import { site } from '../../i18n/site'

interface ScannerProps {
  readonly id: SampleId
}

const FRAME: Frame = { minX: SAMPLE_SHEET.originX, minY: SAMPLE_SHEET.originY, width: SAMPLE_SHEET.width, height: SAMPLE_SHEET.height }
const REST_AT = 54
/** Starts moving once it is well inside the window. */
const IN_VIEW = '-25% 0px'

/** The picture on one side of a line and what the pen makes of it on the other. The line moves. */
export function Scanner({ id }: ScannerProps): ReactNode {
  const text = site.picture
  const sheet = useRef<HTMLDivElement>(null)
  const { width } = useSize(sheet)
  const isNear = useIsNear(sheet)
  const isInView = useIsNear(sheet, IN_VIEW)
  const [path, setPath] = useState<Toolpath | null>(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [share, take] = useSweep(path !== null && isInView, REST_AT)
  const style: CSSProperties & Record<'--share', number> = { '--share': share / 100 }

  useEffect(() => {
    if (!isNear) return
    let isGone = false
    samplePath(id).then(
      (found) => !isGone && setPath(found),
      () => !isGone && setHasFailed(true),
    )
    return () => {
      isGone = true
    }
  }, [id, isNear])

  const follow = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.buttons !== 1) return
    const box = event.currentTarget.getBoundingClientRect()
    take(Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100)))
  }
  const start = (event: PointerEvent<HTMLDivElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    follow(event)
  }

  return (
    <figure className={styles.scanner} style={style}>
      <div ref={sheet} className={styles.sheet} onPointerDown={path ? start : undefined} onPointerMove={path ? follow : undefined}>
        <img className={styles.picture} src={SAMPLE_URLS[id]} alt={text.alt[id]} width={SAMPLE_WIDTH} height={SAMPLE_HEIGHT} loading="lazy" decoding="async" draggable={false} />
        {path && width > 0 && (
          <div className={styles.lines}>
            <Plot path={path} frame={FRAME} pxPerMm={width / FRAME.width} lineWidth={DEFAULT_PROFILE.lineWidth} seconds={path.stats.seconds} hasTravel={false} transform={null} />
          </div>
        )}
        <span className={styles.edge} />
      </div>
      <Slider label={text.reveal} valueText={`${Math.round(share)}%`} min={0} max={100} value={share} onChange={take} isDisabled={path === null} />
      <p role="status" className={hasFailed ? styles.failure : 'visually-hidden'}>
        {hasFailed && text.failed}
        {isNear && !path && !hasFailed && text.working}
      </p>
    </figure>
  )
}
