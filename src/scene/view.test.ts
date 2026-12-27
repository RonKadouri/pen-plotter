import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, test } from 'vitest'
import type { Vector } from './assembly'
import { createProjector, eyeOf, type Screen, type View } from './view'

const VIEW: View = { target: [94, 74, 22], distance: 258, azimuthDeg: 29, elevationDeg: 37, fovDeg: 40, offset: [-300, 60] }
const SCREEN: Screen = { width: 1440, height: 900 }

/** The same picture taken by three.js, as the scene does it. */
function projectWithThree(at: Vector): readonly [number, number] {
  const { width, height } = SCREEN
  const camera = new PerspectiveCamera(VIEW.fovDeg, width / height, 1, 5000)
  camera.up.set(0, 0, 1)
  camera.position.set(...eyeOf(VIEW))
  camera.lookAt(new Vector3(...VIEW.target))
  camera.setViewOffset(width, height, -VIEW.offset[0], -VIEW.offset[1], width, height)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const point = new Vector3(...at).project(camera)
  return [((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height]
}

describe('eyeOf', () => {
  test('stands in front of the target and above it', () => {
    const [x, y, z] = eyeOf({ ...VIEW, target: [0, 0, 0], azimuthDeg: 0, elevationDeg: 30, distance: 100 })
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(-86.6, 1)
    expect(z).toBeCloseTo(50)
  })

  test('steps to the right for a positive azimuth', () => {
    expect(eyeOf({ ...VIEW, target: [0, 0, 0] })[0]).toBeGreaterThan(0)
  })
})

describe('createProjector', () => {
  const project = createProjector(VIEW, SCREEN)

  test.each<Vector>([
    [0, 0, 0],
    [180, 0, 0],
    [180, 164, 0],
    [92, 71, 0],
    [120, 90, 130],
  ])('puts the point (%d, %d, %d) where the 3D scene does', (x, y, z) => {
    const [expectedX, expectedY] = projectWithThree([x, y, z])
    const actual = project([x, y, z])
    expect(actual.x).toBeCloseTo(expectedX, 6)
    expect(actual.y).toBeCloseTo(expectedY, 6)
  })
})
