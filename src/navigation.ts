import { createContext, useContext, useSyncExternalStore } from 'react'
import { modernAddress, parseRoute } from './router'

/** The browser's own event for a changed address. It is also sent from here, because `pushState` sends none. */
const CHANGED = 'popstate'

/** The address the page was written for ahead of time, where there is no window to ask. */
export const StartAddress = createContext('/')

/** Puts an address from the time of the hashes in its present form, without loading anything. */
export function tidyAddress(): void {
  const { href } = window.location
  const modern = modernAddress(href)
  if (modern !== href) window.history.replaceState(window.history.state, '', modern)
}

/** Calls back after every change of the address, by a link, by hand or with the back button. */
export function onAddressChange(listener: () => void): () => void {
  const onChange = (): void => {
    tidyAddress()
    listener()
  }
  window.addEventListener(CHANGED, onChange)
  return () => window.removeEventListener(CHANGED, onChange)
}

/** The whole address as it is now. */
export function useAddress(): string {
  const start = useContext(StartAddress)
  return useSyncExternalStore(onAddressChange, () => window.location.href, () => start)
}

/** Opens another address of this site without loading the page again, so work in the tool is not lost. */
export function navigate(href: string): void {
  window.history.pushState(null, '', href)
  window.dispatchEvent(new PopStateEvent(CHANGED))
}

const isPlainClick = (event: MouseEvent): boolean => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

/** The page of this site a click leads to, or null when the browser should follow the link itself. */
function targetOf(event: MouseEvent): URL | null {
  if (event.defaultPrevented || !isPlainClick(event) || !(event.target instanceof Element)) return null
  const link = event.target.closest<HTMLAnchorElement>('a[href]')
  if (!link || link.target || link.hasAttribute('download')) return null
  const url = new URL(link.href)
  if (url.origin !== window.location.origin || parseRoute(url.href).page === 'missing') return null
  const { pathname, search } = window.location
  const isInPage = url.hash !== '' && url.pathname === pathname && url.search === search
  return isInPage ? null : url
}

/** Links to pages of this site are plain links, for search engines and new tabs. A plain click on one is followed here. */
export function followLinks(): () => void {
  const onClick = (event: MouseEvent): void => {
    const url = targetOf(event)
    if (!url) return
    event.preventDefault()
    const from = parseRoute(window.location.href).page
    if (url.href !== window.location.href) navigate(url.href)
    // A page that stays does not start again, so it is moved to its place from here.
    if (from !== parseRoute(url.href).page || from === 'tool') return
    const section = document.getElementById(url.hash.slice(1))
    if (section) section.scrollIntoView()
    else window.scrollTo(0, 0)
  }
  document.addEventListener('click', onClick)
  return () => document.removeEventListener('click', onClick)
}
