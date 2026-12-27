import { useLayoutEffect } from 'react'
import { isFirstOfVisit } from './usePage'

/**
 * Shows the section in the address, and says whether there is one. On the first page of a visit the browser
 * has been there already, and whoever has scrolled on since then stays where they are.
 */
export function goToSection(): boolean {
  const section = document.getElementById(window.location.hash.slice(1))
  if (section && !(isFirstOfVisit() && window.scrollY > 0)) section.scrollIntoView()
  return section !== null
}

/** The page before this one may have been scrolled, and so may this one when it goes. */
export function useFreshScroll(): void {
  useLayoutEffect(() => {
    // The first page can be read before its scripts are here, so it is not moved.
    if (!goToSection() && !isFirstOfVisit()) window.scrollTo(0, 0)
    return () => window.scrollTo(0, 0)
  }, [])
}
