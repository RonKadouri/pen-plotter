import type { MouseEvent, ReactNode } from 'react'
import { site } from '../../i18n/site'

/** Moves to the content itself: the address picks the page here, and "#main" would open the project page. */
function skip(event: MouseEvent): void {
  event.preventDefault()
  document.getElementById('main')?.focus()
}

export function SkipLink(): ReactNode {
  return (
    <a className="skip-link" href="#main" onClick={skip}>
      {site.nav.skip}
    </a>
  )
}
