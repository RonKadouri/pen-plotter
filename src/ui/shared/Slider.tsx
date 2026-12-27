import type { CSSProperties, ReactNode } from 'react'
import styles from './Slider.module.css'

interface SliderProps {
  readonly value: number
  readonly min: number
  readonly max: number
  readonly step?: number | undefined
  readonly onChange: (value: number) => void
  /** Names the slider when no visible label does. */
  readonly label?: string | undefined
  readonly id?: string | undefined
  /** The value in words, for screen readers. */
  readonly valueText?: string | undefined
  readonly isDisabled?: boolean | undefined
}

/** A track that is filled up to the value. */
export function Slider({ value, min, max, step = 1, onChange, label, id, valueText, isDisabled = false }: SliderProps): ReactNode {
  const share = max > min ? (Math.min(max, Math.max(min, value)) - min) / (max - min) : 0
  const style: CSSProperties & Record<'--share', number> = { '--share': share }
  return (
    <input
      type="range"
      id={id}
      className={styles.slider}
      style={style}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={isDisabled}
      aria-label={label}
      aria-valuetext={valueText}
      onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
    />
  )
}
