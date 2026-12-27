import type { ReactNode } from 'react'
import { FileButton } from '../FileButton'
import { ACCEPTED_FILES } from '../readDrawing'
import styles from './EmptySheet.module.css'
import { toolText } from '../../../i18n/tool'

interface EmptySheetProps {
  /** A file is being held over the window. */
  readonly isDropping: boolean
  readonly onFile: (file: File) => void
}

/** What the blank paper says before there is a drawing on it. */
export function EmptySheet({ isDropping, onFile }: EmptySheetProps): ReactNode {
  const text = toolText.stage
  return (
    <div className={styles.invitation}>
      <p className={styles.words}>{isDropping ? text.drop : text.title}</p>
      <p className={styles.formats}>{text.formats}</p>
      <FileButton look="bold" label={text.choose} accept={ACCEPTED_FILES} onFile={onFile} />
    </div>
  )
}
