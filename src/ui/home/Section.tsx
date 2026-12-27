import type { ReactNode } from 'react'
import styles from './Section.module.css'

interface SectionProps {
  readonly id: string
  readonly title: ReactNode
  readonly children: ReactNode
  /** Lays out the heading and the children; both are direct children of the element that gets it. */
  readonly className?: string | undefined
}

/** One part of the project page: a heading and what it is about. */
export function Section({ id, title, children, className = '' }: SectionProps): ReactNode {
  const titleId = `${id}-title`
  return (
    <section id={id} className={styles.section} aria-labelledby={titleId} tabIndex={-1}>
      <div className={`container ${className}`}>
        <h2 id={titleId} className="title">
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}
