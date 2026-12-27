import type { ReactNode } from 'react'
import styles from './Switch.module.css'

interface SwitchProps {
  readonly label: string
  readonly isOn: boolean
  readonly onChange: (isOn: boolean) => void
  readonly isDisabled?: boolean | undefined
}

/** On or off, at once. */
export function Switch({ label, isOn, onChange, isDisabled = false }: SwitchProps): ReactNode {
  return (
    <label className={styles.switch}>
      <input type="checkbox" role="switch" className="visually-hidden" checked={isOn} disabled={isDisabled} onChange={(event) => onChange(event.currentTarget.checked)} />
      <span>{label}</span>
      <span className={styles.track} aria-hidden="true" />
    </label>
  )
}
