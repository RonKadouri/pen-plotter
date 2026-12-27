import { describe, expect, test } from 'vitest'
import type { GrayImage } from '../../core/types'
import { addGrain, at, blankPage, drawLines, repaint } from './test-pictures'
import { autoThreshold } from './threshold'

const inkShare = (image: GrayImage, threshold: number): number =>
  image.data.filter((value) => value < threshold).length / image.data.length

/** A few strokes covering about two percent of the page. */
const strokes = [
  { points: [at(20, 30), at(180, 60)], radius: 1.5 },
  { points: [at(40, 150), at(90, 90)], radius: 1.5 },
]

describe('autoThreshold', () => {
  test('lands in the middle between two tones', () => {
    const image = drawLines(blankPage(100, 100, 200), [{ points: [at(50, 50)], radius: 20 }], 40)
    const threshold = autoThreshold(image)
    expect(threshold).toBeGreaterThan(90)
    expect(threshold).toBeLessThan(150)
  })

  test('is a whole number the threshold slider can show', () => {
    const threshold = autoThreshold(addGrain(drawLines(blankPage(200, 200), strokes), 30, 1))
    expect(Number.isInteger(threshold)).toBe(true)
    expect(threshold).toBeGreaterThanOrEqual(0)
    expect(threshold).toBeLessThanOrEqual(255)
  })

  test.each([255, 200, 128, 40, 0])('sees no ink on an even page of grey %i', (value) => {
    const page = blankPage(50, 50, value)
    expect(inkShare(page, autoThreshold(page))).toBe(0)
  })

  test.each([4, 8, 14])('does not mistake noise of %i grey levels on an empty page for ink', (strength) => {
    const page = addGrain(blankPage(200, 200, 235), strength, 2)
    expect(inkShare(page, autoThreshold(page))).toBe(0)
  })

  test('does not mistake a soft shadow on an empty page for ink', () => {
    const page = repaint(blankPage(200, 200), (_value, x) => 240 - 0.3 * x)
    expect(inkShare(page, autoThreshold(addGrain(page, 5, 5)))).toBe(0)
  })

  test('finds a few thin lines on a page that gets darker towards one side', () => {
    const page = repaint(blankPage(200, 200), (_value, x) => 240 - 0.4 * x)
    const threshold = autoThreshold(addGrain(drawLines(page, strokes, 60), 10, 3))
    expect(threshold).toBeGreaterThan(75)
    expect(threshold).toBeLessThan(150)
  })

  test('prefers strong ink to the faint printed rules of the paper', () => {
    const heights = [15, 35, 55, 75, 95, 115, 135, 155, 175]
    const rules = heights.map((y) => ({ points: [at(0, y), at(200, y)], radius: 1 }))
    const threshold = autoThreshold(drawLines(drawLines(blankPage(200, 200, 245), rules, 205), strokes, 30))
    expect(threshold).toBeLessThan(200)
    expect(threshold).toBeGreaterThan(60)
  })

  test('finds faint pencil', () => {
    const threshold = autoThreshold(addGrain(drawLines(blankPage(200, 200, 235), strokes, 195), 4, 4))
    expect(threshold).toBeGreaterThan(200)
    expect(threshold).toBeLessThan(230)
  })

  test('copes with a picture too small to have edges', () => {
    const image: GrayImage = { width: 2, height: 1, data: Uint8Array.from([10, 250]) }
    expect(inkShare(image, autoThreshold(image))).toBe(0.5)
  })

  test('splits a smooth ramp near the middle', () => {
    const ramp = repaint(blankPage(256, 10), (_value, x) => x)
    expect(autoThreshold(ramp)).toBeGreaterThan(110)
    expect(autoThreshold(ramp)).toBeLessThan(146)
  })
})
