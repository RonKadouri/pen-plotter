import { CylinderGeometry, LatheGeometry, Vector2, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** A plain nozzle to show where the printer's own one is: tip at the origin, upright along z. */
const CONE_HEIGHT = 4
const CONE_RADIUS = 3.2
const TIP_RADIUS = 0.5
const HEX = { radius: 4, height: 3 } as const
const NECK = { radius: 3, height: 6 } as const
const ROUND_STEPS = 32

export function createNozzle(): BufferGeometry {
  const cone = new LatheGeometry(
    [
      new Vector2(0, 0),
      new Vector2(TIP_RADIUS, 0),
      new Vector2(CONE_RADIUS, CONE_HEIGHT),
      new Vector2(0, CONE_HEIGHT),
    ],
    ROUND_STEPS,
  )
  const hex = new CylinderGeometry(HEX.radius, HEX.radius, HEX.height, 6).translate(0, CONE_HEIGHT + HEX.height / 2, 0)
  const neck = new CylinderGeometry(NECK.radius, NECK.radius, NECK.height, ROUND_STEPS).translate(0, CONE_HEIGHT + HEX.height + NECK.height / 2, 0)
  return mergeGeometries([cone, hex, neck]).rotateX(Math.PI / 2)
}
