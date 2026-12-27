/**
 * Turns the printable model files into small binaries for the 3D views.
 * Run with `node scripts/build-models.mjs` after changing a file in public/models.
 *
 * Layout of a .bin (little endian):
 *   uint32 vertexCount, uint32 indexCount, uint32 edgeCount, uint32 slotEdgeCount
 *   float32 x 3 origin, float32 step            position = origin + step * integer
 *   uint16 x 3 per vertex, then int8 x 3 per vertex (normal), padded to 4 bytes
 *   uint16 per index (triangles), then uint16 x 2 per edge, the air slots' edges last
 *
 * outlines.json holds what the parts look like from the side, for the flat drawings.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dot, faceNormal, readPart, sharedLines, subtract, unit, weld } from './mesh.mjs'
import { outlineOf } from './outline.mjs'

const root = new URL('../', import.meta.url)
const outDir = new URL('src/scene/models/', root)

const EDGE_ANGLE_DEG = 28
/** Loose lines smaller than this look like specks and say nothing about the part. */
const SMALLEST_FIGURE_MM = 3
const MAX_STEPS = 65_535
const HEADER_BYTES = 32

/** The mount's air slots. Lines around bars this thin run together into a black patch when seen from the side. */
const SLOTS = { low: [-Infinity, 37, -41.5], high: [Infinity, 49, -31.5] }
const NO_OUTLINE = [0, 0, 0]

const isInSlots = (point) => point.every((value, axis) => value > SLOTS.low[axis] && value < SLOTS.high[axis])

/** Joins things that belong together. Ask for the root of one to know its group. */
function createGroups(count) {
  const parents = Array.from({ length: count }, (_, i) => i)
  const rootOf = (start) => {
    let index = start
    while (parents[index] !== index) index = parents[index] = parents[parents[index]]
    return index
  }
  return { rootOf, join: (a, b) => { parents[rootOf(a)] = rootOf(b) } }
}

function cornerAngle(corner, one, other) {
  const cosine = dot(unit(subtract(one, corner)), unit(subtract(other, corner)))
  return Math.acos(Math.max(-1, Math.min(1, cosine)))
}

/**
 * Finds the edges a technical drawing shows, where the surface really turns, and gives
 * each smooth stretch between them corners of its own, with its own normals.
 * A line shared by more than two faces is a seam where two bodies of the model touch: no edge,
 * and neither are the slivers folded along it.
 */
function analyse(mesh) {
  const { vertices, faces } = mesh
  const normals = faces.map((face) => unit(faceNormal(vertices, face)))
  const isSmooth = (one, other) => dot(normals[one], normals[other]) >= Math.cos((EDGE_ANGLE_DEG * Math.PI) / 180)
  const lines = sharedLines(mesh)

  const corners = createGroups(faces.length * 3)
  const cornerOf = (face, vertex) => face * 3 + faces[face].indexOf(vertex)
  for (const { ends, faces: [first, ...others] } of lines) {
    for (const other of others.filter((face) => isSmooth(first, face))) {
      for (const end of ends) corners.join(cornerOf(first, end), cornerOf(other, end))
    }
  }

  const roots = faces.flatMap((_, face) => [0, 1, 2].map((i) => corners.rootOf(face * 3 + i)))
  const places = new Map([...new Set(roots)].map((root, i) => [root, i]))
  const sums = [...places].map(() => [0, 0, 0])
  roots.forEach((root, corner) => {
    const [face, i] = [Math.floor(corner / 3), corner % 3]
    const [at, one, other] = [0, 1, 2].map((step) => vertices[faces[face][(i + step) % 3]])
    const angle = cornerAngle(at, one, other)
    const place = places.get(root)
    sums[place] = sums[place].map((value, axis) => value + normals[face][axis] * angle)
  })

  const pointOf = (root) => vertices[faces[Math.floor(root / 3)][root % 3]]
  const seams = new Set(lines.filter((line) => line.faces.length > 2).flatMap((line) => line.ends))
  const turning = lines.filter(({ ends, faces: [one, other] }) =>
    !ends.every((end) => seams.has(end)) && (other === undefined || !isSmooth(one, other)))
  return {
    vertices: [...places.keys()].map(pointOf),
    normals: sums.map(unit),
    faces: faces.map((_, face) => [0, 1, 2].map((i) => places.get(roots[face * 3 + i]))),
    edges: withoutSpecks(vertices, turning).map(({ ends, faces: [face] }) => ends.map((end) => places.get(roots[cornerOf(face, end)]))),
  }
}

/** Follows lines that share an end, and drops the figures too small to mean anything. */
function withoutSpecks(vertices, lines) {
  const figures = createGroups(vertices.length)
  for (const { ends: [from, to] } of lines) figures.join(from, to)
  const sizeOf = (figure) => {
    const points = figure.flatMap(({ ends }) => ends.map((index) => vertices[index]))
    return Math.hypot(...[0, 1, 2].map((axis) => {
      const values = points.map((point) => point[axis])
      return Math.max(...values) - Math.min(...values)
    }))
  }
  const groups = Map.groupBy(lines, ({ ends }) => figures.rootOf(ends[0]))
  return [...groups.values()].filter((figure) => sizeOf(figure) >= SMALLEST_FIGURE_MM).flat()
}

function encode(welded) {
  const mesh = analyse(welded)
  const normals = mesh.normals.map((normal, i) => (isInSlots(mesh.vertices[i]) ? NO_OUTLINE : normal))
  const isSlotEdge = ([a]) => isInSlots(mesh.vertices[a])
  const slotEdges = mesh.edges.filter(isSlotEdge)
  const edges = [...mesh.edges.filter((edge) => !isSlotEdge(edge)), ...slotEdges]
  const lows = [0, 1, 2].map((axis) => mesh.vertices.reduce((low, v) => Math.min(low, v[axis]), Infinity))
  const highs = [0, 1, 2].map((axis) => mesh.vertices.reduce((high, v) => Math.max(high, v[axis]), -Infinity))
  const step = Math.max(...subtract(highs, lows)) / MAX_STEPS

  const count = mesh.vertices.length
  if (count > MAX_STEPS) throw new Error(`Too many vertices for 16-bit indices: ${count}`)
  const normalsAt = HEADER_BYTES + count * 6
  const indicesAt = Math.ceil((normalsAt + count * 3) / 4) * 4
  const edgesAt = indicesAt + mesh.faces.length * 6
  const out = Buffer.alloc(edgesAt + edges.length * 4)

  const counts = [count, mesh.faces.length * 3, edges.length - slotEdges.length, slotEdges.length]
  counts.forEach((value, i) => out.writeUInt32LE(value, i * 4))
  ;[...lows, step].forEach((value, i) => out.writeFloatLE(value, 16 + i * 4))
  mesh.vertices.forEach((vertex, i) => {
    vertex.forEach((value, axis) => out.writeUInt16LE(Math.round((value - lows[axis]) / step), HEADER_BYTES + i * 6 + axis * 2))
    normals[i].forEach((value, axis) => out.writeInt8(Math.round(value * 127), normalsAt + i * 3 + axis))
  })
  mesh.faces.flat().forEach((index, i) => out.writeUInt16LE(index, indicesAt + i * 2))
  edges.flat().forEach((index, i) => out.writeUInt16LE(index, edgesAt + i * 2))
  return { out, vertices: count, edges: edges.length }
}

/** Seen from the side: first towards you, then up. A turn about the pen comes before it. */
const fromTheSide = (turnDeg) => ([x, y, z]) => {
  const turn = (turnDeg * Math.PI) / 180
  return [-(x * Math.sin(turn) + y * Math.cos(turn)), z]
}

/** In a rim notch the rib points 60 degrees to the side. */
const PARKED_TURN_DEG = 60

const TARGETS = ['mount.bin', 'carrier.bin']

mkdirSync(outDir, { recursive: true })
const [mount, carrier] = [readPart('mount'), readPart('carrier')]
const seen = (triangles, turnDeg = 0) => outlineOf(triangles.map((corners) => corners.map(fromTheSide(turnDeg))))
const outlines = { mount: seen(mount), carrier: seen(carrier), carrierParked: seen(carrier, PARKED_TURN_DEG) }
writeFileSync(new URL('outlines.json', outDir), `${JSON.stringify(outlines)}\n`)
for (const [name, loops] of Object.entries(outlines)) {
  process.stdout.write(`${name}: ${loops.length} loops, ${loops.flat().length} points\n`)
}

for (const [i, target] of TARGETS.entries()) {
  const mesh = weld([mount, carrier][i])
  const { out, vertices, edges } = encode(mesh)
  writeFileSync(new URL(target, outDir), out)
  process.stdout.write(`${target}: ${vertices} vertices, ${mesh.faces.length} triangles, ${edges} edges, ${Math.round(out.length / 1024)} KB\n`)
}
