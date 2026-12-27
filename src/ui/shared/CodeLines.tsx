import type { ReactNode } from 'react'
import styles from './CodeLines.module.css'
import type { NumberedLine } from './excerpt'

interface CodeLinesProps {
  readonly label: string
  readonly lines: readonly NumberedLine[]
  /** Number of the line to mark, or null for none. */
  readonly marked: number | null
}

/** Splits a line where its comment starts, so the comment can step back. */
const split = (text: string): readonly [code: string, comment: string] => {
  const at = text.indexOf(';')
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at)]
}

/** A piece of a G-code file. */
export function CodeLines({ label, lines, marked }: CodeLinesProps): ReactNode {
  return (
    <figure className={styles.figure}>
      <figcaption className="visually-hidden">{label}</figcaption>
      <ol className={styles.lines}>
        {lines.map(({ number, text }) => {
          const [code, comment] = split(text)
          return (
            <li key={number} className={styles.line} data-marked={number === marked || undefined}>
              <span className={styles.number}>{number}</span>
              <code className={styles.code}>
                {code}
                <span className={styles.comment}>{comment}</span>
              </code>
            </li>
          )
        })}
      </ol>
    </figure>
  )
}
