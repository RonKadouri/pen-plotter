import { useId, type ReactNode } from 'react'
import { Slider } from '../../shared/Slider'
import styles from './SliderField.module.css'

interface SliderFieldProps {
  readonly label: string
  readonly value: number
  readonly onChange: (value: number) => void
  readonly min: number
  readonly max: number
  readonly step?: number
  /** The value in words, beside the label. */
  readonly valueText: string
  readonly isDisabled?: boolean
}

export function SliderField({ label, valueText, ...slider }: SliderFieldProps): ReactNode {
  const id = useId()
  return (
    <div>
      <div className={styles.head}>
        <label htmlFor={id}>{label}</label>
        <span className={styles.value}>{valueText}</span>
      </div>
      <Slider id={id} valueText={valueText} {...slider} />
    </div>
  )
}
