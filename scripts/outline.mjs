/** The outline a part shows from the side, for the flat drawings: fill its shadow, then walk around it. */

export const CELL_MM = 0.04
/** Straightens the cells' steps; far below what a drawing can show. */
const TOLERANCE_MM = 0.05
const LEAST_AREA_MM2 = 0.6
const DECIMALS = 2

const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

function fillTriangle(grid, corners) {
  const { cells, columns } = grid
  const [left, right] = [Math.min, Math.max].map((pick) => pick(...corners.map(([x]) => x)))
  const [low, high] = [Math.min, Math.max].map((pick) => pick(...corners.map(([, y]) => y)))
  const turn = Math.sign(area(...corners)) || 1
  for (let row = Math.floor(low); row <= Math.ceil(high); row++) {
    for (let column = Math.floor(left); column <= Math.ceil(right); column++) {
      const middle = [column + 0.5, row + 0.5]
      const isInside = corners.every((corner, i) => area(corner, corners[(i + 1) % 3], middle) * turn >= 0)
      if (isInside) cells[row * columns + column] = 1
    }
  }
}

function shadow(triangles) {
  const points = triangles.flat()
  const lows = [0, 1].map((axis) => points.reduce((low, point) => Math.min(low, point[axis]), Infinity) - 2 * CELL_MM)
  const highs = [0, 1].map((axis) => points.reduce((high, point) => Math.max(high, point[axis]), -Infinity) + 2 * CELL_MM)
  const [columns, rows] = [0, 1].map((axis) => Math.ceil((highs[axis] - lows[axis]) / CELL_MM) + 2)
  const grid = { cells: new Uint8Array(columns * rows), columns, rows, lows }
  for (const corners of triangles) {
    fillTriangle(grid, corners.map((point) => point.map((value, axis) => (value - lows[axis]) / CELL_MM)))
  }
  return grid
}

/** Walks along the cells' sides with the filled cells on the left. */
function walkAround({ cells, columns, rows }) {
  const isFilled = (column, row) => column >= 0 && row >= 0 && column < columns && row < rows && cells[row * columns + column] === 1
  const key = (x, y) => y * (columns + 1) + x
  const steps = new Map()
  const add = (from, to) => steps.set(key(...from), [...(steps.get(key(...from)) ?? []), { from, to }])
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (!isFilled(column, row)) continue
      if (!isFilled(column, row - 1)) add([column, row], [column + 1, row])
      if (!isFilled(column + 1, row)) add([column + 1, row], [column + 1, row + 1])
      if (!isFilled(column, row + 1)) add([column + 1, row + 1], [column, row + 1])
      if (!isFilled(column - 1, row)) add([column, row + 1], [column, row])
    }
  }
  const loops = []
  for (const start of steps.keys()) {
    while (steps.get(start)?.length) {
      const loop = []
      let at = start
      while (steps.get(at)?.length) {
        const { from, to } = steps.get(at).pop()
        loop.push(from)
        at = key(...to)
      }
      loops.push(loop)
    }
  }
  return loops
}

const distanceToLine = (point, from, to) => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  return length === 0 ? Math.hypot(point[0] - from[0], point[1] - from[1]) : Math.abs(area(from, to, point)) / length
}

/** Ramer, Douglas and Peucker's way of dropping points a line does not need. */
export function simplify(points, tolerance) {
  const kept = new Set([0, points.length - 1])
  const open = [[0, points.length - 1]]
  while (open.length) {
    const [from, to] = open.pop()
    let [farthest, distance] = [-1, tolerance]
    for (let i = from + 1; i < to; i++) {
      const away = distanceToLine(points[i], points[from], points[to])
      if (away > distance) [farthest, distance] = [i, away]
    }
    if (farthest < 0) continue
    kept.add(farthest)
    open.push([from, farthest], [farthest, to])
  }
  return [...kept].sort((a, b) => a - b).map((i) => points[i])
}

const loopArea = (loop) => Math.abs(loop.reduce((sum, [x, y], i) => sum + x * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * y, 0)) / 2

/** Closed loops in millimetres, the largest first; the last point is not repeated. */
export const outlineOf = (triangles) => loopsOf(shadow(triangles))

/** The same for any grid of cells that are filled or not. */
export function loopsOf(grid) {
  const round = (value) => Number(value.toFixed(DECIMALS))
  return walkAround(grid)
    .map((loop) => loop.map(([x, y]) => [grid.lows[0] + x * CELL_MM, grid.lows[1] + y * CELL_MM]))
    .filter((loop) => loopArea(loop) > LEAST_AREA_MM2)
    .sort((a, b) => loopArea(b) - loopArea(a))
    .map((loop) => {
      const half = Math.floor(loop.length / 2)
      const there = simplify(loop.slice(0, half + 1), TOLERANCE_MM)
      const back = simplify([...loop.slice(half), loop[0]], TOLERANCE_MM)
      return [...there.slice(0, -1), ...back.slice(0, -1)].map((point) => point.map(round))
    })
}
