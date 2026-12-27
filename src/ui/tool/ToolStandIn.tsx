import type { ReactNode } from 'react'
import { site } from '../../i18n/site'
import { toolText } from '../../i18n/tool'
import { GUIDE_HREF } from '../../router'
import { ToolHeader } from './ToolHeader'
import layout from './ToolPage.module.css'
import styles from './ToolStandIn.module.css'

/** What the page of the tool says before the tool itself is there, in the same frame. */
export function ToolStandIn({ isOpening = false }: { readonly isOpening?: boolean }): ReactNode {
  const { heading, about } = toolText
  return (
    <div className={layout.page}>
      <ToolHeader />
      <main id="main" className={layout.main} tabIndex={-1}>
        <section className={styles.cell}>
          <h1 className="title">{heading}</h1>
          <p className={styles.text}>{about.text}</p>
          <p>
            <a href={GUIDE_HREF}>{about.guide}</a>
          </p>
          {isOpening && <p role="status" className="visually-hidden">{site.opening}</p>}
        </section>
        <div className={layout.column}>
          <div className={styles.cell} />
        </div>
      </main>
    </div>
  )
}
