/**
 * Draws the pen carrier the way the drawings of the mount and the pen look: two tones and
 * the lines that show. Run with `node scripts/build-kit.mjs` after changing the carrier's file.
 *
 * art/carrier.svg is the carrier by itself. In art/kit.json only the layers of the carrier and
 * the pen are replaced; those of the mount come from the drawings themselves (build-art.mjs).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { cross, dot, faceNormal, readPart, sharedLines, subtract, unit, weld } from './mesh.mjs'
import { CELL_MM, loopsOf, simplify } from './outline.mjs'

const ART = new URL('../src/art/', import.meta.url)
const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const pen = readJson('../src/scene/pen.json')

const LEAN = (20 * Math.PI) / 180
/** From the sleeve's rim to the pen's tip, as in src/scene/assembly.ts. */
const RIM_TO_TIP = 86
const INK = '#141414'
const COLORS = { carrier: { lit: '#f04e00', shaded: '#c23f00' }, pen: { lit: '#3d3d3d', shaded: '#1f1f1f' } }

/** Where the two drawings were seen from, and where the middle of the sleeve's rim is in them. */
const VIEWS = {
  carrier: { azimuthDeg: -38, elevationDeg: 24, rim: [27.35, -48.62] },
  kit: { azimuthDeg: -36, elevationDeg: 26, rim: [26.11, -46.09] },
}

const EDGE_ANGLE_DEG = 28
/** Faces that look further to the right than this are in the shade. */
const SHADE_FROM = 0.3
/** A line is hidden when something is this much nearer than it. */
const HIDDEN_MM = 0.25
const SAMPLE_MM = 0.08
const LINE_TOLERANCE_MM = 0.03
const SHORTEST_LINE_MM = 0.3
const PEN_STEPS = 48
const SIDES = 6
/** Further to the front than this is the rib, which stands out through the sleeve's slot. */
const RIB_FROM = -8.4

const radians = (degrees) => (degrees * Math.PI) / 180

/** A ring of points around the pen's axis. A six-sided one has its corners front and back. */
const ring = (radius, height, steps) =>
  Array.from({ length: steps }, (_, i) => [radius * Math.sin((2 * Math.PI * i) / steps), radius * Math.cos((2 * Math.PI * i) / steps), height - RIM_TO_TIP])

function turned(profile, steps) {
  const rings = profile.map(([radius, height]) => ring(radius, height, steps))
  return rings.slice(1).flatMap((upper, i) =>
    upper.flatMap((_, k) => {
      const [next, lower] = [(k + 1) % steps, rings[i]]
      return [[lower[k], upper[k], upper[next]], [lower[k], upper[next], lower[next]]]
    }))
}

const penTriangles = () => [
  ...turned(pen.nose, PEN_STEPS),
  ...turned([[0, pen.bodyFrom], [pen.cornerRadius, pen.bodyFrom], [pen.cornerRadius, pen.bodyTo], [pen.endRadius, pen.length], [0, pen.length]], SIDES),
]

/** A part's mesh with what each face is: whose it is, how it is lit, and whether it passes in front of the sleeve. */
function describe(name, triangles, look) {
  const mesh = weld(triangles)
  const placed = mesh.vertices.map(look.place)
  // The picture's down is the other way round, which would turn every face inside out.
  const normals = mesh.faces.map((face) => unit(faceNormal(placed, face)).map((value) => -value))
  const isInFront = mesh.faces.map((face) => {
    const [, y, z] = [0, 1, 2].map((axis) => face.reduce((sum, index) => sum + mesh.vertices[index][axis], 0) / face.length)
    return z > 0 || (name === 'carrier' && y < RIB_FROM)
  })
  return { name, mesh, placed, normals, isInFront }
}

/** Turns the machine's directions into the picture's: right, down, and towards the eye. */
function lookFrom({ azimuthDeg, elevationDeg, rim }) {
  const [azimuth, elevation] = [radians(azimuthDeg), radians(elevationDeg)]
  const right = [Math.cos(azimuth), Math.sin(azimuth), 0]
  const toEye = [Math.sin(azimuth) * Math.cos(elevation), -Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation)]
  const down = cross(right, toEye)
  const project = (point) => [rim[0] + dot(point, right), rim[1] + dot(point, down), dot(point, toEye)]
  const leaned = ([x, y, z]) => [x, y * Math.cos(LEAN) - z * Math.sin(LEAN), y * Math.sin(LEAN) + z * Math.cos(LEAN)]
  return { project, place: (point) => project(leaned(point)) }
}

function createPicture(points) {
  const lows = [0, 1].map((axis) => points.reduce((low, point) => Math.min(low, point[axis]), Infinity) - 4 * CELL_MM)
  const highs = [0, 1].map((axis) => points.reduce((high, point) => Math.max(high, point[axis]), -Infinity) + 4 * CELL_MM)
  const [columns, rows] = [0, 1].map((axis) => Math.ceil((highs[axis] - lows[axis]) / CELL_MM))
  return { lows, columns, rows, depth: new Float32Array(columns * rows).fill(-Infinity), owner: new Int32Array(columns * rows).fill(-1) }
}

/** Draws one triangle into the picture wherever it is the nearest so far. */
function paint({ lows, columns, rows, depth, owner }, corners, id) {
  const [a, b, c] = corners.map(([x, y, z]) => [(x - lows[0]) / CELL_MM - 0.5, (y - lows[1]) / CELL_MM - 0.5, z])
  const size = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  if (Math.abs(size) < 1e-9) return
  const [left, right] = [Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))), Math.min(columns - 1, Math.floor(Math.max(a[0], b[0], c[0])))]
  const [top, bottom] = [Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))), Math.min(rows - 1, Math.floor(Math.max(a[1], b[1], c[1])))]
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / size
      const w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / size
      const z = a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2])
      const at = y * columns + x
      if (v < 0 || w < 0 || v + w > 1 || z <= depth[at]) continue
      depth[at] = z
      owner[at] = id
    }
  }
}

function render(parts, others) {
  const picture = createPicture(parts.flatMap(({ placed }) => placed))
  const faces = parts.flatMap((part) => part.mesh.faces.map((face, index) => ({ part, index, face })))
  faces.forEach(({ part, face }, id) => paint(picture, face.map((index) => part.placed[index]), id))
  const own = { ...picture, depth: picture.depth.slice(), owner: picture.owner.slice() }
  for (const corners of others) paint(picture, corners, -1)
  return { own, withOthers: picture, faces }
}

const pathOf = (points, end = '') => `M${points.map((point) => point.map((value) => Number(value.toFixed(2))).join(' ')).join('L')}${end}`

function fillsOf({ own, withOthers, faces }, isWanted) {
  const { columns, rows, lows } = own
  const maskOf = (test) => loopsOf({ columns, rows, lows, cells: Uint8Array.from(own.owner, (id, at) => (id >= 0 && isWanted(faces[id], withOthers.owner[at] === id) && test(faces[id]) ? 1 : 0)) })
  return Object.entries(COLORS).flatMap(([name, { lit, shaded }]) => {
    const isOwn = ({ part }) => part.name === name
    const isShaded = ({ part, index }) => part.normals[index][0] > SHADE_FROM
    return [
      { fill: lit, loops: maskOf(isOwn) },
      { fill: shaded, loops: maskOf((face) => isOwn(face) && isShaded(face)) },
    ].filter(({ loops }) => loops.length > 0).map(({ fill, loops }) => ({ fill, d: loops.map((loop) => pathOf(loop, 'Z')).join('') }))
  })
}

const nearestAround = ({ lows, columns, rows, depth }, [x, y]) => {
  const [column, row] = [Math.floor((x - lows[0]) / CELL_MM), Math.floor((y - lows[1]) / CELL_MM)]
  let farthest = Infinity
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const [c, r] = [column + dx, row + dy]
      if (c >= 0 && r >= 0 && c < columns && r < rows) farthest = Math.min(farthest, depth[r * columns + c])
    }
  }
  return farthest
}

/** The stretches of a line that nothing covers. */
function shownStretches(picture, from, to) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / SAMPLE_MM))
  const points = Array.from({ length: steps + 1 }, (_, i) => from.map((value, axis) => value + ((to[axis] - value) * i) / steps))
  const stretches = [[]]
  for (const point of points) {
    if (nearestAround(picture, point) <= point[2] + HIDDEN_MM) stretches.at(-1).push(point)
    else if (stretches.at(-1).length) stretches.push([])
  }
  return stretches.filter((stretch) => stretch.length > 1).map((stretch) => [stretch[0], stretch.at(-1)].map(([x, y]) => [x, y]))
}

/** Lines where the surface turns, and where it turns away from the eye. */
function linesOf(part) {
  const isSharp = (one, other) => dot(part.normals[one], part.normals[other]) < Math.cos(radians(EDGE_ANGLE_DEG))
  const facesEye = (face) => part.normals[face][2] > 0
  return sharedLines(part.mesh).filter(({ faces: [one, other, more] }) =>
    more === undefined && (other === undefined || (isSharp(one, other) && (facesEye(one) || facesEye(other))) || facesEye(one) !== facesEye(other)))
}

const keyOf = (point) => point.map((value) => Math.round(value / (2 * CELL_MM))).join(',')

/** Joins stretches end to end, so the corners between them are drawn as corners. */
function chained(stretches) {
  const open = new Set(stretches)
  const byEnd = Map.groupBy(stretches.flatMap((stretch) => stretch.map((point) => ({ stretch, key: keyOf(point) }))), ({ key }) => key)
  const nextAt = (point) => byEnd.get(keyOf(point))?.find(({ stretch }) => open.has(stretch))?.stretch
  const grown = (line) => {
    for (let next = nextAt(line.at(-1)); next; next = nextAt(line.at(-1))) {
      open.delete(next)
      line = [...line, keyOf(next[0]) === keyOf(line.at(-1)) ? next[1] : next[0]]
    }
    return line
  }
  return stretches.flatMap((stretch) => (open.delete(stretch) ? [grown(grown(stretch).toReversed())] : []))
}

const lengthOf = (line) => line.slice(1).reduce((sum, point, i) => sum + Math.hypot(...subtract(point, line[i])), 0)

function strokeOf({ own, withOthers }, parts, isWanted) {
  const stretches = parts.flatMap((part) =>
    linesOf(part)
      .filter(({ faces }) => isWanted === null || faces.some((face) => part.isInFront[face]) === isWanted)
      .flatMap(({ ends }) => shownStretches(isWanted ? withOthers : own, ...ends.map((end) => part.placed[end]))))
  const lines = chained(stretches).filter((line) => lengthOf(line) > SHORTEST_LINE_MM)
  return { fill: 'none', d: lines.map((line) => pathOf(simplify(line, LINE_TOLERANCE_MM))).join('') }
}

function drawCarrier() {
  const look = lookFrom(VIEWS.carrier)
  const parts = [describe('carrier', readPart('carrier'), look)]
  const picture = render(parts, [])
  const [fills, lines] = [fillsOf(picture, () => true), strokeOf(picture, parts, null)]
  const { lows, columns, rows } = picture.own
  const margin = 1.8
  const box = [lows[0] - margin, lows[1] - margin, columns * CELL_MM + 2 * margin, rows * CELL_MM + 2 * margin].map((value) => value.toFixed(1))
  const paths = fills.map(({ fill, d }) => `<path fill="${fill}" fill-rule="evenodd" d="${d}"/>`).join('')
  const [, stroke] = /stroke-width="([^"]*)"/.exec(readFileSync(new URL('mount.svg', ART), 'utf8')) ?? []
  writeFileSync(new URL('carrier.svg', ART), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${Math.round(box[2] * 6)}" height="${Math.round(box[3] * 6)}">${paths}<path fill="none" stroke="${INK}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" d="${lines.d}"/></svg>`)
}

function drawKit() {
  const look = lookFrom(VIEWS.kit)
  const parts = [describe('carrier', readPart('carrier'), look), describe('pen', penTriangles(), look)]
  const picture = render(parts, readPart('mount').map((corners) => corners.map(look.project)))
  const isAbove = ({ part, index }, isUncovered) => part.isInFront[index] && isUncovered
  const layers = {
    behind: [...fillsOf(picture, (face, isUncovered) => !isAbove(face, isUncovered)), strokeOf(picture, parts, false)],
    above: [...fillsOf(picture, isAbove), strokeOf(picture, parts, true)],
  }
  writeFileSync(new URL('kit.json', ART), JSON.stringify({ ...readJson('../src/art/kit.json'), ...layers }))
}

drawCarrier()
drawKit()
