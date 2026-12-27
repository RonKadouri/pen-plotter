import type { ReactNode } from 'react'
import actions from './actions.module.css'
import styles from './Failure.module.css'
import { site } from '../../i18n/site'

/** What is left to say when the page itself broke. */
export function Failure(): ReactNode {
  const { failure } = site
  return (
    <main id="main" className={`container ${styles.failure}`} role="alert">
      <h1 className="title">{failure.title}</h1>
      <p>{failure.text}</p>
      <button type="button" className={actions.bold} onClick={() => window.location.reload()}>
        {failure.reload}
      </button>
    </main>
  )
}
