import { useEffect, useRef } from 'react'
import { ORIGIN, PAGES, type PageName } from '../../i18n/pages'

let isFirstPage = true

/** Whether nothing was shown on this visit before the page that is starting now. */
export const isFirstOfVisit = (): boolean => isFirstPage

/**
 * Names the page. When it takes the place of another one, focus moves to its start, or to the
 * section in the address, as it would after a page load, so keyboards and screen readers continue from there.
 */
export function usePage(name: PageName): void {
  const isFirst = useRef(isFirstPage)

  useEffect(() => {
    const { title, description, path } = PAGES[name]
    document.title = title
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${ORIGIN}${path}`)
  }, [name])

  useEffect(() => {
    isFirstPage = false
    if (isFirst.current) return
    const start = document.getElementById(window.location.hash.slice(1)) ?? document.getElementById('main')
    start?.focus({ preventScroll: true })
  }, [])
}
