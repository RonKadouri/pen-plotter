/** Reading the printable files, and the few things about a mesh that every picture of it needs. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const inPublic = (name) => fileURLToPath(new URL(`../public/models/${name}`, import.meta.url))

const WELD_MM = 1e-3
const STL_HEADER = 84
const STL_RECORD = 50

/** The sleeve's axis leans 20 degrees; these come from measuring the two meshes. */
const LEAN = (20 * Math.PI) / 180
const SLEEVE = { front: 89.136, side: 90, rim: 79.07 }
const CARRIER = { x: 87.99, y: 90, shoulder: 38 }

export const subtract = (a, b) => a.map((value, i) => value - b[i])
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a) => {
  const length = Math.hypot(...a)
  return length > 0 ? a.map((value) => value / length) : [0, 0, 0]
}

function readStl(path) {
  const data = readFileSync(path)
  const count = data.readUInt32LE(STL_HEADER - 4)
  return Array.from({ length: count }, (_, i) =>
    Array.from({ length: 3 }, (_, corner) =>
      [0, 4, 8].map((axis) => data.readFloatLE(STL_HEADER + i * STL_RECORD + 12 + corner * 12 + axis)),
    ),
  )
}

/** Merge corners that share a position, so normals and edges can be worked out. */
export function weld(triangles) {
  const seen = new Map()
  const vertices = []
  const indexOf = (point) => {
    const key = point.map((value) => Math.round(value / WELD_MM)).join(',')
    if (!seen.has(key)) {
      seen.set(key, vertices.length)
      vertices.push(point)
    }
    return seen.get(key)
  }
  const faces = triangles.map((corners) => corners.map(indexOf)).filter(([a, b, c]) => a !== b && b !== c && a !== c)
  return { vertices, faces }
}

export const faceNormal = (vertices, [a, b, c]) =>
  cross(subtract(vertices[b], vertices[a]), subtract(vertices[c], vertices[a]))

/** For every line of the mesh: its two ends, and the faces that share it. */
export function sharedLines({ faces }) {
  const lines = new Map()
  faces.forEach((face, index) => {
    face.forEach((from, i) => {
      const ends = [from, face[(i + 1) % 3]].sort((a, b) => a - b)
      const line = lines.get(ends.join(',')) ?? { ends, faces: [] }
      lines.set(ends.join(','), { ends, faces: [...line.faces, index] })
    })
  })
  return [...lines.values()]
}

/**
 * Both parts are saved in the machine's own directions: x to the right, y away from
 * you, z up. The origin is the middle of the sleeve's rim, where the carrier rests.
 */
const rimHeight = -SLEEVE.front * Math.sin(LEAN) + SLEEVE.rim * Math.cos(LEAN)
const rimFront = SLEEVE.front * Math.cos(LEAN) + SLEEVE.rim * Math.sin(LEAN)
const mountToMachine = ([x, y, z]) => [y - SLEEVE.side, rimFront - x, z - rimHeight]

/** The carrier is printed upside down. Its own frame keeps z along the pen, rib to the front (-y). */
const carrierToAxis = ([x, y, z]) => [-(y - CARRIER.y), -(x - CARRIER.x), CARRIER.shoulder - z]

const PARTS = {
  mount: { file: 'a1-mini-pen-mount.stl', transform: mountToMachine },
  carrier: { file: 'a1-mini-pen-carrier.stl', transform: carrierToAxis },
}

/** The triangles of a printed part, in the machine's own directions. */
export const readPart = (name) => readStl(inPublic(PARTS[name].file)).map((corners) => corners.map(PARTS[name].transform))
