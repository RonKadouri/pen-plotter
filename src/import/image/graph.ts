import { stepsAround } from './ink'

/** A line of touching cells between two nodes. A node is a free end or a place where lines meet. */
export interface Branch {
  /** Numbers of the nodes at both ends. They are equal when the line returns to where it left. */
  readonly from: number
  readonly to: number
  /** Cells from node to node, both included. */
  readonly cells: readonly number[]
}

export interface Graph {
  readonly branches: readonly Branch[]
  /** Closed lines that meet no other. The first cell is not repeated. */
  readonly loops: readonly (readonly number[])[]
  /** Marks without a direction. */
  readonly dots: readonly number[]
}

/** On a line every cell has two neighbours. Any other number makes it an end, a crossing or a dot. */
const ON_A_LINE = 2
/** Touching cells of one crossing are at most this far apart. On a fine chessboard they touch across the whole page. */
const MAX_KNOT = 3

/** How many branch ends come together at each node. */
export function degrees(branches: readonly Branch[]): ReadonlyMap<number, number> {
  const counts = new Map<number, number>()
  for (const { from, to } of branches) {
    counts.set(from, (counts.get(from) ?? 0) + 1)
    counts.set(to, (counts.get(to) ?? 0) + 1)
  }
  return counts
}

export const reversed = ({ from, to, cells }: Branch): Branch => ({ from: to, to: from, cells: cells.toReversed() })

/** Distance between the middles of two cells. */
export const gapBetween = (a: number, b: number, stride: number): number =>
  Math.hypot((a % stride) - (b % stride), Math.floor(a / stride) - Math.floor(b / stride))

/** How many cells of a thinned drawing are ends, dots or part of a crossing. Much quicker to find than the graph. */
export function countNodeCells(line: Uint8Array, stride: number): number {
  const steps = stepsAround(stride)
  let count = 0
  for (let cell = line.indexOf(1); cell !== -1; cell = line.indexOf(1, cell + 1)) {
    let neighbours = 0
    for (const step of steps) neighbours += line[cell + step]
    if (neighbours !== ON_A_LINE) count++
  }
  return count
}

/** Reads a drawing thinned to single cells as lines between nodes. */
export function skeletonGraph(line: Uint8Array, stride: number): Graph {
  const steps = stepsAround(stride)
  const neighboursOf = (cell: number): number[] => steps.map((step) => cell + step).filter((next) => line[next] === 1)

  const lineCells: number[] = []
  const nodeCells: number[] = []
  for (let cell = line.indexOf(1); cell !== -1; cell = line.indexOf(1, cell + 1)) {
    const isNode = neighboursOf(cell).length !== ON_A_LINE
    ;(isNode ? nodeCells : lineCells).push(cell)
  }

  const nodes = numberNodes(nodeCells, neighboursOf, stride)
  const visited = new Set<number>()
  /** Follows single cells from `start` until a node, or back to the start of a loop. */
  const follow = (start: number, first: number): number[] => {
    const path = [start]
    let previous = start
    let cell = first
    while (!nodes.has(cell) && cell !== start) {
      visited.add(cell)
      path.push(cell)
      const next = neighboursOf(cell).find((neighbour) => neighbour !== previous) ?? start
      previous = cell
      cell = next
    }
    path.push(cell)
    return path
  }

  const lines = nodeCells.flatMap((start) =>
    neighboursOf(start)
      .filter((next) => !nodes.has(next))
      .flatMap((next) => (visited.has(next) ? [] : [follow(start, next)])),
  )
  const loops = lineCells.flatMap((start) => {
    if (visited.has(start)) return []
    visited.add(start)
    return [follow(start, neighboursOf(start)[0]).slice(0, -1)]
  })
  const nodeOf = (cell: number): number => nodes.get(cell) as number
  const branches = [...lines, ...stepsBetween(nodes, neighboursOf)].map((cells): Branch => {
    return { from: nodeOf(cells[0]), to: nodeOf(cells[cells.length - 1]), cells }
  })
  const attached = degrees(branches)
  const lone = nodeCells.filter((cell) => !attached.has(nodeOf(cell)))
  return { branches, loops, dots: [...new Map(lone.map((cell) => [nodeOf(cell), cell])).values()] }
}

type NeighbourFinder = (cell: number) => readonly number[]

/** Gives touching node cells the same number, so a knot of cells counts as one meeting point. */
function numberNodes(
  nodeCells: readonly number[],
  neighboursOf: NeighbourFinder,
  stride: number,
): ReadonlyMap<number, number> {
  const unnumbered = new Set(nodeCells)
  const nodes = new Map<number, number>()
  let count = 0
  for (const start of nodeCells) {
    if (!unnumbered.delete(start)) continue
    const isNear = (cell: number): boolean => gapBetween(start, cell, stride) <= MAX_KNOT
    const knot = [start]
    for (const cell of knot) {
      nodes.set(cell, count)
      knot.push(...neighboursOf(cell).filter((next) => isNear(next) && unnumbered.delete(next)))
    }
    count++
  }
  return nodes
}

/** The step from one node to the next wherever two of them touch, once for each pair. */
function stepsBetween(
  nodes: ReadonlyMap<number, number>,
  neighboursOf: NeighbourFinder,
): readonly (readonly [number, number])[] {
  const steps = new Map<string, readonly [number, number]>()
  for (const [cell, node] of nodes) {
    for (const next of neighboursOf(cell)) {
      const other = nodes.get(next)
      if (other !== undefined && other > node) steps.set(`${node}-${other}`, [cell, next])
    }
  }
  return [...steps.values()]
}

interface BranchEnd {
  readonly branch: number
  readonly atStart: boolean
}

/** Turns lines that meet end to end, with no third line there, into one. */
export function joinThrough(branches: readonly Branch[]): Pick<Graph, 'branches' | 'loops'> {
  const ends = endsByNode(branches)
  const used = new Set<number>()
  const isPassage = (node: number): boolean => ends.get(node)?.length === 2

  const follow = (start: Branch, index: number): Branch => {
    used.add(index)
    const cells = [...start.cells]
    let to = start.to
    for (;;) {
      const next = isPassage(to) ? ends.get(to)?.find(({ branch }) => !used.has(branch)) : undefined
      if (!next) return { from: start.from, to, cells }
      used.add(next.branch)
      const piece = next.atStart ? branches[next.branch] : reversed(branches[next.branch])
      for (const cell of piece.cells) {
        if (cell !== cells[cells.length - 1]) cells.push(cell)
      }
      to = piece.to
    }
  }

  const joined = branches.flatMap((branch, i) => {
    if (used.has(i) || (isPassage(branch.from) && isPassage(branch.to))) return []
    return [follow(isPassage(branch.from) ? reversed(branch) : branch, i)]
  })
  const loops = branches.flatMap((branch, i) => {
    if (used.has(i)) return []
    const { cells } = follow(branch, i)
    return [cells[cells.length - 1] === cells[0] ? cells.slice(0, -1) : cells]
  })
  return { branches: joined, loops }
}

function endsByNode(branches: readonly Branch[]): ReadonlyMap<number, readonly BranchEnd[]> {
  const ends = new Map<number, BranchEnd[]>()
  const add = (node: number, end: BranchEnd): void => {
    const known = ends.get(node)
    if (known) known.push(end)
    else ends.set(node, [end])
  }
  branches.forEach(({ from, to }, branch) => {
    add(from, { branch, atStart: true })
    add(to, { branch, atStart: false })
  })
  return ends
}
