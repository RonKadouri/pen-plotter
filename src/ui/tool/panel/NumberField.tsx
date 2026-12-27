import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { formatNumber, parseNumber } from '../format'
import styles from './NumberField.module.css'
import { toolText } from '../../../i18n/tool'

interface NumberFieldProps {
  readonly label: string
  readonly value: number
  readonly onChange: (value: number) => void
  readonly min: number
  readonly max: number
  readonly unit: string
  /** What the arrow keys add; ten times as much with Shift. */
  readonly step?: number
  readonly digits?: number
  readonly isDisabled?: boolean
  /** Passes a typed number on only when it is finished, for a value that cannot simply be changed back. */
  readonly isAppliedOnLeave?: boolean
}

const BIG_STEPS = 10

/** A number that can be typed or stepped. Only values within the limits get through. */
export function NumberField({ label, value, onChange, min, max, unit, step = 1, digits = 2, isDisabled = false, isAppliedOnLeave = false }: NumberFieldProps): ReactNode {
  const text = toolText
  const id = useId()
  /** What is being typed. Null shows the value itself. */
  const [draft, setDraft] = useState<string | null>(null)
  const typed = draft === null ? value : parseNumber(draft)
  const isWrong = typed === null || typed < min || typed > max

  /** Never more digits than the field shows. Adding 0 turns -0 into 0. */
  const pass = (number: number): void => onChange(Number(number.toFixed(digits)) + 0)

  const passIfPossible = (entry: string): void => {
    const number = parseNumber(entry)
    if (number !== null && number >= min && number <= max) pass(number)
  }

  const type = (next: string): void => {
    setDraft(next)
    if (!isAppliedOnLeave) passIfPossible(next)
  }

  const finish = (): void => {
    if (isAppliedOnLeave && draft !== null) passIfPossible(draft)
    setDraft(null)
  }

  const nudge = (event: KeyboardEvent): void => {
    if (event.key === 'Enter') finish()
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const change = (event.key === 'ArrowUp' ? step : -step) * (event.shiftKey ? BIG_STEPS : 1)
    setDraft(null)
    pass(Math.min(max, Math.max(min, value + change)))
  }

  return (
    <div className={styles.field} data-wrong={isWrong || undefined}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <span className={styles.entry}>
        <input
          id={id}
          className={styles.input}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          role="spinbutton"
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuetext={`${formatNumber(value, digits)} ${unit}`}
          aria-invalid={isWrong}
          aria-describedby={isWrong ? `${id}-limits` : undefined}
          disabled={isDisabled}
          value={draft ?? formatNumber(value, digits)}
          onChange={(event) => type(event.currentTarget.value)}
          onKeyDown={nudge}
          onBlur={finish}
        />
        <span className={styles.unit}>{unit}</span>
      </span>
      {isWrong && (
        <span id={`${id}-limits`} className={styles.limits}>
          {text.between(formatNumber(min), formatNumber(max))}
        </span>
      )}
    </div>
  )
}
