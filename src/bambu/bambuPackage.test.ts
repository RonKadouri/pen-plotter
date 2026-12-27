import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../core/profile'
import { heightTestJob } from '../pipeline/heightTest'
import { bambuPackage, canSendFromBambuStudio, type PackageInput } from '.'

const PNG = new Uint8Array([137, 80, 78, 71])
const SMALL = new Uint8Array([137, 80])
const INPUT: PackageInput = { title: 'moons', gcode: 'G28\nM400 U1\n', seconds: 284.6, picture: PNG, smallPicture: SMALL }

const unpack = (change: Partial<PackageInput> = {}): Readonly<Record<string, Uint8Array>> => unzipSync(bambuPackage({ ...INPUT, ...change }))
const read = (files: Readonly<Record<string, Uint8Array>>, name: string): string => strFromU8(files[name] ?? new Uint8Array())

describe('bambuPackage', () => {
  test('holds the G-code as it was checked, byte for byte', () => {
    const gcode = '; Drawing: ירח é 🌙\r\nG21\nG1 X1 Y2 F600\n'

    expect(unpack({ gcode })['Metadata/plate_1.gcode']).toEqual(new TextEncoder().encode(gcode))
  })

  test('has the checksum of those bytes, in capitals as Bambu Studio writes it', () => {
    expect(read(unpack({ gcode: 'abc' }), 'Metadata/plate_1.gcode.md5')).toBe('900150983CD24FB0D6963F7D28E17F72')
    expect(read(unpack({ gcode: 'é' }), 'Metadata/plate_1.gcode.md5')).toMatch(/^[0-9A-F]{32}$/)
  })

  test('names every file that the others refer to', () => {
    const files = unpack()
    const texts = Object.keys(files).filter((name) => /\.(?:rels|config)$/.test(name)).map((name) => read(files, name))
    const targets = texts.flatMap((text) => [...text.matchAll(/(?:Target="\/|_file" value=")([^"]+)"/g)].map(([, target]) => target ?? ''))

    expect(targets).toContain('Metadata/plate_1.gcode')
    expect(targets.filter((target) => !(target in files))).toEqual([])
  })

  test('says which printer it is for, how long it takes and that it has one plate', () => {
    const info = read(unpack(), 'Metadata/slice_info.config')

    expect(info).toContain('key="printer_model_id" value="N1"')
    expect(info).toContain('key="prediction" value="285"')
    expect(info.match(/<plate>/g)).toHaveLength(1)
  })

  test('shows its pictures, a small one where a small one belongs', () => {
    const files = unpack()

    expect(files['Metadata/plate_1.png']).toEqual(PNG)
    expect(files['Metadata/plate_1_small.png']).toEqual(SMALL)
  })

  test('brings no commands or temperatures of its own', () => {
    const files = unpack()
    const others = Object.keys(files).filter((name) => !/plate_1\.gcode$|\.png$/.test(name))

    for (const name of others) expect(read(files, name)).not.toMatch(/\bM1(?:04|09|40|90)\b|\bG28\b|_gcode"|temperature/)
  })

  test('has a title that cannot break out of its place', () => {
    const model = read(unpack({ title: '</metadata><build>&"' }), '3D/3dmodel.model')

    expect(model).toContain('&lt;/metadata&gt;&lt;build&gt;&amp;&quot;')
  })

  test('carries a real file of the tool unchanged', () => {
    const paper = { width: 105, height: 148, originX: 37, originY: 10 }
    const { gcode, violations } = heightTestJob(paper, DEFAULT_PROFILE, { dryRun: false, date: '2026-12-25' })

    expect(violations).toEqual([])
    expect(read(unpack({ gcode }), 'Metadata/plate_1.gcode')).toBe(gcode)
  })
})

test('only the A1 mini is sent to this way, because nobody has opened a package for the A1', () => {
  expect(canSendFromBambuStudio('a1-mini')).toBe(true)
  expect(canSendFromBambuStudio('a1')).toBe(false)
})
