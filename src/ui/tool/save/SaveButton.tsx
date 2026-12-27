import type { MouseEvent, ReactNode } from 'react'
import { Arrow } from '../../shared/Arrow'
import styles from './SaveButton.module.css'

interface SaveButtonProps {
  readonly label: string
  /** Orange when it can be pressed. */
  readonly isReady: boolean
  readonly isDisabled: boolean
  /** The id of the text that says why. */
  readonly describedBy?: string
  readonly onPress?: () => void
  readonly type?: 'button' | 'submit'
}

/** The one orange cell of the tool. Dark and hatched while there is nothing sound to save. */
export function SaveButton({ label, isReady, isDisabled, describedBy, onPress, type = 'button' }: SaveButtonProps): ReactNode {
  const press = (event: MouseEvent<HTMLButtonElement>): void => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    // Safari does not do this itself, and a dialog that opens here gives the focus back to whatever had it.
    event.currentTarget.focus()
    onPress?.()
  }

  return (
    // Stays focusable while it cannot be pressed, so the reason can be read out.
    <button type={type} className={styles.button} data-ready={isReady || undefined} aria-disabled={isDisabled} aria-describedby={describedBy} onClick={press}>
      {label}
      <Arrow to="down" />
    </button>
  )
}
