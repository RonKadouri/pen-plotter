import type { ReactNode } from 'react'
import { PAGES } from '../../i18n/pages'
import { site } from '../../i18n/site'
import { useAddress } from '../../navigation'
import { parseRoute } from '../../router'

interface PageLinkProps {
  readonly page: 'model' | 'guide'
  readonly className?: string | undefined
}

/** A link in a menu, which also says when it leads to the page it is on. */
export function PageLink({ page, className }: PageLinkProps): ReactNode {
  const isHere = parseRoute(useAddress()).page === page
  return (
    <a className={className} href={PAGES[page].path} aria-current={isHere ? 'page' : undefined}>
      {site.nav[page]}
    </a>
  )
}
