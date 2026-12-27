// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest'
import type { GrayImage } from '../../core/types'
import { LoadError, readDrawing } from './readDrawing'

const SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><path d="M10 10H60V60H10Z"/></svg>'
const GRAY: GrayImage = { width: 96, height: 48, data: new Uint8Array(96 * 48).fill(255) }

const file = (content: BlobPart, name: string, type = ''): File => new File([content], name, { type })
const noPicture = () => Promise.reject(new Error('not a picture'))

const codeOf = async (work: Promise<unknown>): Promise<string> => {
  const error: unknown = await work.then(() => null, (reason: unknown) => reason)
  return error instanceof LoadError ? error.code : `no LoadError but ${String(error)}`
}

describe('a picture that was averaged down', () => {
  test('says how much of its size in the file is left, and keeps that out of the picture itself', async () => {
    const image = { width: 2, height: 1, data: Uint8Array.from([0, 255]) }
    const read = await readDrawing(new File(['x'], 'big.png', { type: 'image/png' }), async () => ({ ...image, sizeShare: 0.4 }))
    expect(read.sizeShare).toBe(0.4)
    expect(read.source).toEqual({ kind: 'image', name: 'big', image })
  })
})

describe('readDrawing', () => {
  test('reads an SVG in its own millimetres and drops the ending from its name', async () => {
    const drawing = await readDrawing(file(SQUARE, 'my house.svg', 'image/svg+xml'), noPicture)

    expect(drawing.name).toBe('my house')
    expect(drawing.source.kind).toBe('vector')
    expect(drawing.bounds.maxX - drawing.bounds.minX).toBeCloseTo(50)
    expect(drawing.hasFill).toBe(true)
    expect(drawing.trace).toBeUndefined()
  })

  test('goes by the ending when the system gives no type', async () => {
    expect((await readDrawing(file(SQUARE, 'HOUSE.SVG'), noPicture)).source.kind).toBe('vector')
  })

  test('reads an SVG saved as UTF-16', async () => {
    const bytes = Uint8Array.from([0xff, 0xfe, ...Array.from(SQUARE).flatMap((letter) => [letter.charCodeAt(0), 0])])

    expect((await readDrawing(file(bytes, 'old.svg'), noPicture)).bounds.maxX).toBeCloseTo(60)
  })

  test('reads a picture and suggests how to draw it', async () => {
    const decode = vi.fn(() => Promise.resolve(GRAY))

    const drawing = await readDrawing(file('...', 'cat.JPG', 'image/jpeg'), decode)

    expect(drawing.source).toEqual({ kind: 'image', name: 'cat', image: GRAY })
    expect(drawing.bounds.maxX).toBeCloseTo(25.4)
    expect(drawing.trace?.mode).toBe('centerline')
  })

  test('refuses other kinds of file by name', async () => {
    expect(await codeOf(readDrawing(file('...', 'part.stl'), noPicture))).toBe('wrong-type')
    expect(await codeOf(readDrawing(file('...', 'photo.heic', 'image/heic'), noPicture))).toBe('wrong-type')
  })

  test('says when a picture cannot be opened', async () => {
    expect(await codeOf(readDrawing(file('...', 'broken.png', 'image/png'), noPicture))).toBe('unreadable')
  })

  test('says what is wrong with an SVG', async () => {
    expect(await codeOf(readDrawing(file('<svg', 'cut.svg'), noPicture))).toBe('bad-xml')
    expect(await codeOf(readDrawing(file('<html/>', 'page.svg'), noPicture))).toBe('not-svg')
  })

  test('refuses an SVG with nothing to draw, and says what was in it', async () => {
    const text = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><text x="10" y="50">hello</text></svg>'

    const error: unknown = await readDrawing(file(text, 'text.svg'), noPicture).catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(LoadError)
    expect(error).toMatchObject({ code: 'nothing-to-draw', warnings: [{ code: 'unsupported-element', detail: 'text' }] })
  })
})
