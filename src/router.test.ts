import { describe, expect, test } from 'vitest'
import { GUIDE_HREF, MODEL_HREF, modernAddress, parseRoute, sectionHref, toolHref } from './router'

describe('parseRoute', () => {
  test.each(['/', '/#parts', '/index.html', '/?from=somewhere', '/#/unknown'])('"%s" is the home page', (address) => {
    expect(parseRoute(address)).toEqual({ page: 'home' })
  })

  test.each([
    ['/model/', 'model'],
    ['/model', 'model'],
    ['/guide/index.html', 'guide'],
    ['/guide/#fit', 'guide'],
    ['/nothing/', 'missing'],
    ['/404.html', 'missing'],
    ['/models/a1-mini-pen-mount.stl', 'missing'],
  ])('"%s" is the page called %s', (address, page) => {
    expect(parseRoute(address)).toEqual({ page })
  })

  test.each(['/tool/', '/tool', 'https://penplotter.net/tool/'])('"%s" is the tool with nothing loaded', (address) => {
    expect(parseRoute(address)).toEqual({ page: 'tool', template: null, calibrate: false })
  })

  test('a template, the calibration file and the height test have addresses of their own', () => {
    expect(parseRoute('/tool/?template=moons')).toEqual({ page: 'tool', template: 'moons', calibrate: false })
    expect(parseRoute('/tool/?calibrate')).toEqual({ page: 'tool', template: null, calibrate: true })
    expect(parseRoute('/tool/?height')).toEqual({ page: 'tool', template: null, calibrate: false, testHeight: true })
  })
})

describe('modernAddress', () => {
  test.each([
    ['/#/', '/'],
    ['/#/model', '/model/'],
    ['/#/tool', '/tool/'],
    ['/#/tool?template=one%20line', '/tool/?template=one%20line'],
    ['https://penplotter.net/#/tool?height', '/tool/?height'],
    ['/#/tool?calibrate', '/tool/?calibrate'],
  ])('leads from "%s" to "%s"', (old, address) => {
    expect(modernAddress(old)).toBe(address)
    expect(parseRoute(old)).toEqual(parseRoute(address))
  })

  test.each(['/', '/#parts', '/tool/?template=moons', '/guide/#fit'])('leaves "%s" alone', (address) => {
    expect(modernAddress(address)).toBe(address)
  })
})

test('every link is read back by parseRoute', () => {
  expect(parseRoute(toolHref())).toEqual({ page: 'tool', template: null, calibrate: false })
  expect(parseRoute(toolHref({ template: 'one line' }))).toMatchObject({ template: 'one line' })
  expect(parseRoute(toolHref({ calibrate: true }))).toMatchObject({ calibrate: true })
  expect(parseRoute(toolHref({ testHeight: true }))).toMatchObject({ testHeight: true, calibrate: false })
  expect(parseRoute(MODEL_HREF)).toEqual({ page: 'model' })
  expect(parseRoute(GUIDE_HREF)).toEqual({ page: 'guide' })
  expect(parseRoute(sectionHref('files'))).toEqual({ page: 'home' })
})
