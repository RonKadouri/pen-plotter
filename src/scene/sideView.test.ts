import { describe, expect, test } from 'vitest'
import { pressed, raised, tailLength } from './sideView'

describe('the side view', () => {
  test('stands on the point before the head presses', () => {
    expect(pressed(0, false)).toEqual({ head: { x: 0, y: 0 }, tip: { x: 0, y: 0 }, slide: 0 })
  })

  test('without the correction the tip leaves the point, towards you, by what the spec gives', () => {
    const { head, tip } = pressed(2, false)
    expect(head).toEqual({ x: 0, y: -2 })
    expect(tip.x).toBeCloseTo(0.73, 2)
    expect(tip.y).toBe(0)
  })

  test('with the correction the head moves away by as much, and the tip stays on the point', () => {
    const { head, tip } = pressed(2, true)
    expect(head.x).toBeCloseTo(-0.73, 2)
    expect(head.y).toBe(-2)
    expect(tip.x).toBe(0)
  })

  test('the pen stays on the axis of its sleeve in every case', () => {
    const slope = Math.tan((20 * Math.PI) / 180)
    for (const isCorrected of [true, false]) {
      const { head, tip } = pressed(1.3, isCorrected)
      // The axis crosses the paper where the head's own shift, up or down, carries it.
      expect(tip.x - head.x).toBeCloseTo((tip.y - head.y) * slope, 9)
    }
  })

  test('raises everything together for a dry run', () => {
    expect(raised(10)).toEqual({ head: { x: 0, y: 10 }, tip: { x: 0, y: 10 }, slide: 0 })
  })

  test('measures the tail that is left on the paper', () => {
    expect(tailLength(2, false)).toBeCloseTo(0.73, 2)
    expect(tailLength(2, true)).toBe(0)
    expect(tailLength(0, false)).toBe(0)
  })
})
