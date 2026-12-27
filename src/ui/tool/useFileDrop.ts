import { useEffect, useRef, useState } from 'react'

const holdsFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes('Files') ?? false

/** The whole window catches files. True while one is held over it. */
export function useFileDrop(onFile: (file: File) => void): boolean {
  const [isOver, setIsOver] = useState(false)
  /** The browser reports entering and leaving for every element on the way. */
  const inside = useRef(0)

  useEffect(() => {
    const change = (by: number): void => {
      inside.current = Math.max(0, inside.current + by)
      setIsOver(inside.current > 0)
    }
    const enter = (event: DragEvent): void => {
      if (!holdsFiles(event)) return
      event.preventDefault()
      change(1)
    }
    const leave = (event: DragEvent): void => {
      if (holdsFiles(event)) change(-1)
    }
    // Without this the browser would open the file in place of the page.
    const over = (event: DragEvent): void => {
      if (holdsFiles(event)) event.preventDefault()
    }
    const drop = (event: DragEvent): void => {
      if (!holdsFiles(event)) return
      event.preventDefault()
      change(-inside.current)
      const file = event.dataTransfer?.files[0]
      if (file) onFile(file)
    }
    const listeners = { dragenter: enter, dragleave: leave, dragover: over, drop } as const
    for (const [name, listener] of Object.entries(listeners)) window.addEventListener(name as keyof typeof listeners, listener)
    return () => {
      for (const [name, listener] of Object.entries(listeners)) window.removeEventListener(name as keyof typeof listeners, listener)
    }
  }, [onFile])

  return isOver
}
