import { BufferGeometry, CylinderGeometry, LatheGeometry, Vector2 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import pen from './pen.json'

const ROUND_STEPS = 32

const upright = (geometry: BufferGeometry): BufferGeometry => geometry.rotateX(Math.PI / 2)

/** A six-sided length of the pen. A cylinder's first corner is on z; the bore has its corners front and back. */
const sixSided = (from: number, to: number, topRadius: number): BufferGeometry =>
  new CylinderGeometry(topRadius, pen.cornerRadius, to - from, 6).translate(0, (from + to) / 2, 0)

export interface PenGeometry {
  readonly nose: BufferGeometry
  readonly body: BufferGeometry
}

/** The STABILO point 88 of the drawings, tip at the origin and body up along z. */
export function createPen(): PenGeometry {
  const nose = new LatheGeometry(
    pen.nose.map(([radius = 0, height = 0]) => new Vector2(radius, height)),
    ROUND_STEPS,
  )
  const body = mergeGeometries([sixSided(pen.bodyFrom, pen.bodyTo, pen.cornerRadius), sixSided(pen.bodyTo, pen.length, pen.endRadius)])
  return { nose: upright(nose), body: upright(body) }
}
