import type { ReactNode } from 'react'
import type { ToolpathStats } from '../../../core/types'
import { PlayIcon } from '../../shared/PlayIcon'
import { Slider } from '../../shared/Slider'
import { Switch } from '../../shared/Switch'
import { formatDuration, formatNumber } from '../format'
import styles from './Controls.module.css'
import type { Playback } from './usePlayback'
import { toolText } from '../../../i18n/tool'

interface ControlsProps {
  /** Null while there is no file to run. */
  readonly stats: ToolpathStats | null
  readonly playback: Playback
  readonly hasTravel: boolean
  readonly onTravel: (isOn: boolean) => void
}

const SLIDER_STEPS = 1000
const MM_PER_METRE = 1000
const NO_FILE = '0'

/** Runs the drawing order, and says what the file amounts to. */
export function Controls({ stats, playback, hasTravel, onTravel }: ControlsProps): ReactNode {
  const text = toolText.stage
  const { seconds, isPlaying, isAtEnd, toggle, seek } = playback
  const duration = stats?.seconds ?? 0
  const isIdle = duration === 0
  const time = text.at(formatDuration(seconds), formatDuration(duration))
  const facts = [
    { name: stats?.strokes === 1 ? text.oneStroke : text.strokes, value: stats ? String(stats.strokes) : NO_FILE },
    { name: stats?.lifts === 1 ? text.oneLift : text.lifts, value: stats ? String(stats.lifts) : NO_FILE },
    { name: text.length, value: `${formatNumber((stats?.drawLength ?? 0) / MM_PER_METRE, 1)} ${text.metres}` },
    { name: text.time, value: formatDuration(duration) },
  ]

  return (
    <div className={styles.controls}>
      <div className={styles.run}>
        <button type="button" className={styles.play} onClick={toggle} disabled={isIdle} aria-label={isPlaying ? text.pause : text.play}>
          <PlayIcon shape={isPlaying ? 'playing' : 'paused'} />
        </button>
        <Slider
          label={text.order}
          valueText={time}
          min={0}
          max={SLIDER_STEPS}
          value={isIdle || isAtEnd ? SLIDER_STEPS : Math.round((seconds / duration) * SLIDER_STEPS)}
          onChange={(step) => seek((step / SLIDER_STEPS) * duration)}
          isDisabled={isIdle}
        />
        <span className={styles.clock} aria-hidden="true">
          {formatDuration(seconds)}
        </span>
      </div>
      <div className={styles.about}>
        <dl className={styles.facts}>
          {facts.map(({ name, value }) => (
            <div key={name} className={styles.fact}>
              <dt>{name}</dt>
              <dd className={styles.value}>{value}</dd>
            </div>
          ))}
        </dl>
        <Switch label={text.travel} isOn={hasTravel} onChange={onTravel} />
      </div>
    </div>
  )
}
