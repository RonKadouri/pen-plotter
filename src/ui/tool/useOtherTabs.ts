import { useEffect, type Dispatch } from 'react'
import type { ToolAction } from './state'
import type { TabStore } from './tabStore'

/**
 * Takes over what another tab measured or set, before this one writes over it or draws with something old.
 * A tab that slept heard nothing, so it also looks when somebody comes back to it.
 */
export function useOtherTabs(store: TabStore, dispatch: Dispatch<ToolAction>): void {
  useEffect(() => {
    const look = (): void => {
      const news = store.readNews()
      if (news) dispatch({ type: 'elsewhere', news })
    }
    look()
    const [onWindow, onPage] = [['storage', 'focus', 'pageshow'], 'visibilitychange'] as const
    for (const event of onWindow) window.addEventListener(event, look)
    document.addEventListener(onPage, look)
    return () => {
      for (const event of onWindow) window.removeEventListener(event, look)
      document.removeEventListener(onPage, look)
    }
  }, [store, dispatch])
}
