/** A printed part, unpacked from the compact files written by scripts/build-models.mjs. */
export interface PartMesh {
  readonly positions: Float32Array<ArrayBuffer>
  readonly normals: Int8Array<ArrayBuffer>
  readonly indices: Uint16Array<ArrayBuffer>
  /** Pairs of vertices where the surface turns sharply. */
  readonly edges: Uint16Array<ArrayBuffer>
  /** The same around the mount's air slots, whose bars are thinner than the lines when seen from the side. */
  readonly slotEdges: Uint16Array<ArrayBuffer>
}

const HEADER_BYTES = 32

export function decodePart(file: ArrayBuffer): PartMesh {
  if (file.byteLength < HEADER_BYTES) throw new Error('The model file is too short')
  const [vertexCount = 0, indexCount = 0, edgeCount = 0, slotEdgeCount = 0] = new Uint32Array(file, 0, 4)
  const [x = 0, y = 0, z = 0, step = 0] = new Float32Array(file, 16, 4)
  const origin = [x, y, z] as const

  const normalsAt = HEADER_BYTES + vertexCount * 6
  const indicesAt = Math.ceil((normalsAt + vertexCount * 3) / 4) * 4
  const edgesAt = indicesAt + indexCount * 2
  const slotEdgesAt = edgesAt + edgeCount * 4
  const end = slotEdgesAt + slotEdgeCount * 4
  if (file.byteLength < end) throw new Error('The model file is cut off')

  const steps = new Uint16Array(file, HEADER_BYTES, vertexCount * 3)
  return {
    positions: Float32Array.from(steps, (value, i) => (origin[i % 3] ?? 0) + value * step),
    normals: new Int8Array(file.slice(normalsAt, normalsAt + vertexCount * 3)),
    indices: new Uint16Array(file.slice(indicesAt, edgesAt)),
    edges: new Uint16Array(file.slice(edgesAt, slotEdgesAt)),
    slotEdges: new Uint16Array(file.slice(slotEdgesAt, end)),
  }
}
