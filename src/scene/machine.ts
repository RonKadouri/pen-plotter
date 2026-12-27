import { BufferAttribute, BufferGeometry, EdgesGeometry, Group, Mesh, type Material } from 'three'
import type { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { DRAWING, LEAN_DEG, NOZZLE_FROM_TIP, RIM_TO_TIP, slotClarity, tipFromRim, type Pose, type Vector } from './assembly'
import { decodePart, type PartMesh } from './decodePart'
import { createEdgeLine, createFadingLine, createOutline, createSurface, type SceneColors } from './lineMaterials'
import { createNozzle } from './nozzleGeometry'
import { createPen } from './penGeometry'
import type { Screen } from './view'
import carrierUrl from './models/carrier.bin?url'
import mountUrl from './models/mount.bin?url'

/** The printed parts and a pen, ready to be posed. */
export interface Machine {
  readonly group: Group
  /** Poses the carrier in its sleeve and puts the pen's tip at `tip`, to be seen from `eye`. */
  readonly place: (tip: Vector, pose: Pose, eye: Vector) => void
  /** Takes the size of the picture in the page's own pixels, which the line widths are in. */
  readonly resize: (screen: Screen) => void
  readonly dispose: () => void
}

const EDGE_PX = 1
const OUTLINE_PX = 1.1
const SHARP_EDGE_DEG = 25

const radians = (degrees: number): number => (degrees * Math.PI) / 180

async function fetchPart(url: string): Promise<PartMesh> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load a model file (${response.status})`)
  return decodePart(await response.arrayBuffer())
}

const toGeometry = ({ positions, normals, indices }: PartMesh): BufferGeometry =>
  new BufferGeometry()
    .setAttribute('position', new BufferAttribute(positions, 3))
    .setAttribute('normal', new BufferAttribute(normals, 3, true))
    .setIndex(new BufferAttribute(indices, 1))

const toEdgePositions = ({ positions }: PartMesh, edges: Uint16Array): Float32Array<ArrayBuffer> =>
  Float32Array.from({ length: edges.length * 3 }, (_, i) => positions[(edges[Math.floor(i / 3)] ?? 0) * 3 + (i % 3)] ?? 0)

const createLines = (positions: Float32Array, material: LineMaterial): LineSegments2 =>
  new LineSegments2(new LineSegmentsGeometry().setPositions(positions), material)

const sharpEdges = (geometry: BufferGeometry): Float32Array =>
  Float32Array.from(new EdgesGeometry(geometry, SHARP_EDGE_DEG).getAttribute('position').array)

export interface MachineOptions {
  /** Shows where the printer's own nozzle is. */
  readonly hasNozzle?: boolean
}

export async function loadMachine(colors: SceneColors, { hasNozzle = false }: MachineOptions = {}): Promise<Machine> {
  const [mount, carrier] = await Promise.all([fetchPart(mountUrl), fetchPart(carrierUrl)])
  const plastic = createSurface(colors.plastic, colors.shade)
  const carrierPlastic = createSurface(colors.carrier, colors.carrierShade)
  const penBody = createSurface(colors.pen, colors.penShade)
  const outline = createOutline(colors.line, OUTLINE_PX)
  const edge = createEdgeLine(colors.line, EDGE_PX)
  const slotEdge = createFadingLine(colors.line, EDGE_PX)
  const materials: readonly Material[] = [plastic, carrierPlastic, penBody, outline, edge, slotEdge]

  const drawn = (geometry: BufferGeometry, surface: Material, edges: Float32Array): Group =>
    new Group().add(new Mesh(geometry, outline), new Mesh(geometry, surface), createLines(edges, edge))

  const { nose, body } = createPen()
  const pen = new Group().add(drawn(nose, penBody, sharpEdges(nose)), drawn(body, penBody, sharpEdges(body)))
  pen.position.z = -RIM_TO_TIP
  const sliding = new Group().add(drawn(toGeometry(carrier), carrierPlastic, toEdgePositions(carrier, carrier.edges)), pen)
  const sleeveAxis = new Group().add(sliding)
  sleeveAxis.rotation.x = radians(LEAN_DEG)
  const slots = createLines(toEdgePositions(mount, mount.slotEdges), slotEdge)
  const group = new Group().add(drawn(toGeometry(mount), plastic, toEdgePositions(mount, mount.edges)), slots, sleeveAxis)
  if (hasNozzle) {
    const geometry = createNozzle()
    const nozzle = drawn(geometry, plastic, sharpEdges(geometry))
    const [x, y, z] = tipFromRim(DRAWING)
    nozzle.position.set(x + NOZZLE_FROM_TIP[0], y + NOZZLE_FROM_TIP[1], z + NOZZLE_FROM_TIP[2])
    group.add(nozzle)
  }

  return {
    group,
    place: (tip, pose, eye) => {
      const fromRim = tipFromRim(pose)
      const rim: Vector = [tip[0] - fromRim[0], tip[1] - fromRim[1], tip[2] - fromRim[2]]
      group.position.set(...rim)
      sliding.position.z = pose.lift
      sliding.rotation.z = radians(pose.turnDeg)
      slotEdge.opacity = slotClarity([eye[0] - rim[0], eye[1] - rim[1], eye[2] - rim[2]])
      slots.visible = slotEdge.opacity > 0
    },
    // The lines along the edges follow the picture's size by themselves.
    resize: ({ width, height }) => {
      outline.uniforms['uResolution']?.value.set(width, height)
    },
    dispose: () => {
      group.traverse((child) => {
        if (child instanceof Mesh) child.geometry.dispose()
      })
      for (const material of materials) material.dispose()
    },
  }
}
