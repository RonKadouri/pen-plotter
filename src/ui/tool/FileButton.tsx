import type { ReactNode } from 'react'
import actions from '../shared/actions.module.css'
import styles from './FileButton.module.css'

interface FileButtonProps {
  readonly label: string
  readonly accept: string
  readonly onFile: (file: File) => void
  readonly look: 'bold' | 'thin'
}

/** Opens the system's file picker. */
export function FileButton({ label, accept, onFile, look }: FileButtonProps): ReactNode {
  return (
    <label className={`${actions[look]} ${styles.button}`}>
      <input
        type="file"
        className="visually-hidden"
        accept={accept}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          // Lets the same file be chosen again after it was changed on disk.
          event.currentTarget.value = ''
          if (file) onFile(file)
        }}
      />
      {label}
    </label>
  )
}
