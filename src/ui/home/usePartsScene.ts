import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Pose } from '../../scene/assembly'
import type { PartsFrame, PartsScene } from '../../scene/partsScene'
import type { Screen } from '../../scene/view'
import { prefersLessMotion } from '../shared/motion'
import { useIsNear } from '../shared/useIsNear'

export type PartsStatus = 'loading' | 'ready' | 'unavailable'

interface PartsSceneInput {
  readonly pose: Pose
  readonly turnDeg: number
  readonly onFrame: (frame: PartsFrame, screen: Screen) => void
}

const sizeOf = (host: HTMLElement): Screen => ({ width: host.clientWidth, height: host.clientHeight })

/** Loads the parts when they are about to scroll into view, and keeps them in the asked pose. */
export function usePartsScene(hostRef: RefObject<HTMLElement | null>, input: PartsSceneInput): PartsStatus {
  const [status, setStatus] = useState<PartsStatus>('loading')
  const isNear = useIsNear(hostRef)
  const sceneRef = useRef<PartsScene | null>(null)
  const inputRef = useRef(input)
  const { pose, turnDeg, onFrame } = input

  useEffect(() => {
    inputRef.current = input
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host || !isNear) return
    let isGone = false
    const start = async (): Promise<void> => {
      const [{ createPartsScene }, { readSceneColors }] = await Promise.all([import('../../scene/partsScene'), import('../../scene/readColors')])
      if (isGone) return
      const scene = await createPartsScene({
        host,
        colors: readSceneColors(host),
        screen: sizeOf(host),
        pose: inputRef.current.pose,
        turnDeg: inputRef.current.turnDeg,
        isAnimated: !prefersLessMotion(),
        onFrame: (frame) => inputRef.current.onFrame(frame, sizeOf(host)),
      })
      if (isGone) {
        scene.dispose()
        return
      }
      // The window may have changed while the model was on its way.
      scene.resize(sizeOf(host))
      sceneRef.current = scene
      setStatus('ready')
    }
    start().catch(() => {
      if (!isGone) setStatus('unavailable')
    })
    const observer = new ResizeObserver(() => {
      const screen = sizeOf(host)
      if (screen.width > 0 && screen.height > 0) sceneRef.current?.resize(screen)
    })
    observer.observe(host)
    return () => {
      isGone = true
      observer.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [hostRef, isNear])

  useEffect(() => sceneRef.current?.show(pose), [pose, status])
  // Draws again for a new `onFrame` too: it has not placed the labels yet.
  useEffect(() => sceneRef.current?.turnTo(turnDeg), [turnDeg, status, onFrame])

  return status
}
