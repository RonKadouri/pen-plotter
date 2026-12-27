import { describe, expect, test } from 'vitest'
import type { Branch, Graph } from './graph'
import { countNodeCells, degrees, joinThrough, skeletonGraph } from './graph'

const STRIDE = 12

/** `#` marks a cell of the thinned line. The rows must leave a margin on every side. */
function drawn(...rows: readonly string[]): Uint8Array {
  const line = new Uint8Array(STRIDE * rows.length)
  rows.forEach((row, y) => [...row].forEach((mark, x) => (line[y * STRIDE + x] = mark === '#' ? 1 : 0)))
  return line
}

const graphOf = (...rows: readonly string[]): Graph => skeletonGraph(drawn(...rows), STRIDE)

describe('countNodeCells', () => {
  test('counts ends, crossings and dots but not what lies between', () => {
    expect(countNodeCells(drawn('', '    #', '    #', '    #', ' #######', '    #', '    #', '    #', ''), STRIDE)).toBe(9)
    expect(countNodeCells(drawn('', '  #', ''), STRIDE)).toBe(1)
    expect(countNodeCells(drawn('', '  ##', ' #  #', '  ##', ''), STRIDE)).toBe(0)
  })
})

const cellAt = (x: number, y: number): number => y * STRIDE + x

const ENDS = 1

/** Number of drawings that hang together. */
function piecesOf(branches: readonly Branch[]): number {
  const pieces = branches.reduce<readonly ReadonlySet<number>[]>((known, { from, to }) => {
    const touched = known.filter((piece) => piece.has(from) || piece.has(to))
    return [...known.filter((piece) => !touched.includes(piece)), new Set([from, to, ...touched.flatMap((piece) => [...piece])])]
  }, [])
  return pieces.length
}

describe('skeletonGraph', () => {
  test('reads an open line from end to end', () => {
    const { branches, loops, dots } = graphOf('', ' #', '  ###', '     #', '')
    expect(loops).toEqual([])
    expect(dots).toEqual([])
    expect(branches).toHaveLength(1)
    expect(branches[0].cells).toEqual([cellAt(1, 1), cellAt(2, 2), cellAt(3, 2), cellAt(4, 2), cellAt(5, 3)])
    expect(branches[0].from).not.toBe(branches[0].to)
  })

  test('finds a closed line that meets nothing', () => {
    const { branches, loops } = graphOf('', '  ##', ' #  #', ' #  #', '  ##', '')
    expect(branches).toEqual([])
    expect(loops).toHaveLength(1)
    expect(loops[0]).toHaveLength(8)
    expect(new Set(loops[0]).size).toBe(8)
  })

  test('takes a lone cell for a dot', () => {
    expect(graphOf('', '  #', '').dots).toEqual([cellAt(2, 1)])
  })

  test('counts marks side by side once each', () => {
    const { dots } = graphOf('', ' #  #', ' #  #', '')
    expect(dots.map((cell) => cell % STRIDE)).toEqual([1, 4])
  })

  test('lets the arms of a crossing share one node', () => {
    const { branches } = graphOf('', '    #', '    #', '    #', ' #######', '    #', '    #', '    #', '')
    const counts = [...degrees(branches).values()]
    expect(branches).toHaveLength(4)
    expect(counts.filter((count) => count === ENDS)).toHaveLength(4)
    expect(counts.filter((count) => count > ENDS)).toEqual([4])
  })

  test('takes a knot of touching junction cells for one node', () => {
    const { branches } = graphOf('', ' #    #', '  #  #', '   ##', '   ##', '  #  #', ' #    #', '')
    expect(branches).toHaveLength(4)
    expect([...degrees(branches).values()].filter((count) => count > ENDS)).toEqual([4])
  })

  test('does not take a whole lattice for one crossing', () => {
    const { branches } = graphOf('', ...Array.from({ length: 9 }, (_, y) => (y % 2 ? '  # # # # #' : ' # # # # #')), '')
    const cellsOf = new Map<number, number[]>()
    for (const { from, to, cells } of branches) {
      cellsOf.set(from, [...(cellsOf.get(from) ?? []), cells[0]])
      cellsOf.set(to, [...(cellsOf.get(to) ?? []), cells[cells.length - 1]])
    }
    const columnOf = (cell: number): number => cell % STRIDE
    for (const cells of cellsOf.values()) {
      expect(Math.max(...cells.map(columnOf)) - Math.min(...cells.map(columnOf))).toBeLessThanOrEqual(4)
      expect((Math.max(...cells) - Math.min(...cells)) / STRIDE).toBeLessThan(3)
    }
    // Every cell can be reached from every other, as before.
    expect(piecesOf(branches)).toBe(1)
  })

  test('keeps a loop that hangs on a line', () => {
    const { branches, loops } = graphOf('', ' ###', '    ####', '    #   #', '     ###', '')
    expect(loops).toEqual([])
    const own = branches.filter(({ from, to }) => from === to)
    expect(branches).toHaveLength(2)
    expect(own).toHaveLength(1)
  })
})

describe('joinThrough', () => {
  test('makes one line of two that meet end to end', () => {
    const { branches, loops } = joinThrough([
      { from: 1, to: 2, cells: [10, 11, 12] },
      { from: 3, to: 2, cells: [14, 13, 12] },
    ])
    expect(loops).toEqual([])
    expect(branches).toEqual([{ from: 1, to: 3, cells: [10, 11, 12, 13, 14] }])
  })

  test('leaves a junction of three alone', () => {
    const star = [1, 2, 3].map((end) => ({ from: 0, to: end, cells: [20, 20 + end] }))
    expect(joinThrough(star).branches).toEqual(star)
  })

  test('closes a ring once nothing else is attached to it', () => {
    const { branches, loops } = joinThrough([
      { from: 1, to: 2, cells: [10, 11, 12] },
      { from: 2, to: 1, cells: [12, 22, 21, 10] },
    ])
    expect(branches).toEqual([])
    expect(loops).toEqual([[10, 11, 12, 22, 21]])
  })
})
