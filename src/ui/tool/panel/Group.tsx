import type { ReactNode } from 'react'
import styles from './Group.module.css'

interface GroupProps {
  readonly title: string
  /** What it is set to now, readable while the group is closed. */
  readonly summary: string
  readonly isFirstOpen?: boolean
  readonly children: ReactNode
}

/** One part of the panel, open or closed. */
export function Group({ title, summary, isFirstOpen = false, children }: GroupProps): ReactNode {
  return (
    <details className={styles.group} open={isFirstOpen}>
      <summary className={styles.head}>
        <h2 className={styles.title}>{title}</h2>
        <span className={styles.summary}>{summary}</span>
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  )
}
