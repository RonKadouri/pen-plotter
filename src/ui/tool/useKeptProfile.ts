import { useEffect, useRef, useState } from 'react'
import { checkProfile, type SavedProfile } from '../../core/profileFile'
import { openBrowserStore, type OpenStore } from './browserStore'
import { keepProfile } from './profileStorage'

/** Keeps every change to the profile for the next visit. False when the browser refuses. */
export function useKeptProfile(saved: SavedProfile, open: OpenStore = openBrowserStore): boolean {
  const [isKept, setIsKept] = useState(true)
  const last = useRef(saved)

  useEffect(() => {
    if (saved === last.current || checkProfile(saved.profile).length > 0) return
    last.current = saved
    setIsKept(keepProfile(saved, open))
  }, [saved, open])

  return isKept
}
