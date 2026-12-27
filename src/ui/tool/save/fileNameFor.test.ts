import { describe, expect, test } from 'vitest'
import { fileNameFor } from './fileNameFor'

describe('fileNameFor', () => {
  test('makes a name the card and the printer can show', () => {
    expect(fileNameFor('שלום', false, 'a1-mini')).toMatch(/^[\w-]+\.gcode$/)
    expect(fileNameFor('my drawing', false, 'a1-mini')).toBe('my-drawing.gcode')
  })

  test('does not add the ending twice', () => {
    expect(fileNameFor('moons.gcode', false, 'a1-mini')).toBe('moons.gcode')
  })

  test('marks a dry run in the name', () => {
    expect(fileNameFor('moons', true, 'a1-mini')).toBe('moons-dry.gcode')
  })

  test('keeps the mark when a long name has to be cut', () => {
    const name = fileNameFor('a very long name for a drawing that does not fit on the screen', true, 'a1-mini')

    expect(name.endsWith('-dry.gcode')).toBe(true)
    expect(name.length).toBeLessThanOrEqual(40)
  })

  test('has a name even when nothing usable was typed', () => {
    expect(fileNameFor('   ', true, 'a1-mini')).toMatch(/^\w+-dry\.gcode$/)
  })

  test('marks a file for the A1, which must not run on the A1 mini', () => {
    expect(fileNameFor('moons', false, 'a1')).toBe('moons-a1.gcode')
    expect(fileNameFor('moons', true, 'a1')).toBe('moons-a1-dry.gcode')

    const long = fileNameFor('a very long name for a drawing that does not fit on the screen', true, 'a1')
    expect(long).toMatch(/-a1-dry\.gcode$/)
    expect(long.length).toBeLessThanOrEqual(40)
  })
})
