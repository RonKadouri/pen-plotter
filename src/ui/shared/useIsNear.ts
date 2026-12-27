import { useEffect, useState, type RefObject } from 'react'

/** How far ahead of the window something starts getting ready. */
const AHEAD = '700px 0px'

/** Turns true, and stays true, once the element is about to scroll into view, or into `margin` around the window. */
export function useIsNear(ref: RefObject<Element | null>, margin: string = AHEAD): boolean {
  const [isNear, setIsNear] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element || isNear) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) setIsNear(true)
      },
      { rootMargin: margin },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, margin, isNear])

  return isNear
}
