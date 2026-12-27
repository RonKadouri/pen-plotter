// Draws the picture for shared links and the icons that cannot be SVG: node scripts/build-images.mjs
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const base64 = async (path) => (await readFile(path)).toString('base64')
const [icon, kit, font] = await Promise.all(['public/favicon.svg', 'src/art/model/hero.svg', 'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'].map(base64))
const svg = (data) => `data:image/svg+xml;base64,${data}`

const PICTURE = `<style>
  @font-face { font-family: Geist; font-weight: 100 900; src: url(data:font/woff2;base64,${font}); }
  body { margin: 0; width: 1200px; height: 630px; position: relative; overflow: hidden; background: #e4e4e4; color: #141414; font-family: Geist, sans-serif; }
  img { position: absolute; right: 36px; top: 24px; height: 582px; }
  i { position: absolute; left: 0; top: 0; width: 1200px; height: 20px; background: #f04e00; }
  h1 { position: absolute; left: 64px; top: 84px; width: 680px; margin: 0; font-size: 98px; font-weight: 650; line-height: 0.96; letter-spacing: -0.045em; }
  p { position: absolute; left: 64px; bottom: 60px; width: 600px; margin: 0; font-size: 33px; line-height: 1.3; }
</style><img src="${svg(kit)}"><i></i><h1>Bambu Lab A1&nbsp;mini pen plotter</h1><p>Printable mount + SVG and picture to G-code in the browser</p>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })

async function draw(html, width, height, isClear = false) {
  await page.setViewportSize({ width, height })
  await page.setContent(html)
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((image) => image.decode())]))
  return page.screenshot({ omitBackground: isClear })
}
const iconAt = (size, background) => draw(`<body style="margin:0;background:${background}"><img src="${svg(icon)}" width="${size}" height="${size}" style="display:block">`, size, size, true)

/** An .ico file that holds one PNG. */
function ico(png, size) {
  const head = Buffer.alloc(22)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(1, 4)
  head.writeUInt8(size, 6)
  head.writeUInt8(size, 7)
  head.writeUInt16LE(1, 10)
  head.writeUInt16LE(32, 12)
  head.writeUInt32LE(png.length, 14)
  head.writeUInt32LE(head.length, 18)
  return Buffer.concat([head, png])
}

await writeFile('public/og.png', await draw(PICTURE, 1200, 630))
await writeFile('public/favicon.ico', ico(await iconAt(32, 'transparent'), 32))
// The phone rounds the corners itself, so there is colour behind them.
await writeFile('public/apple-touch-icon.png', await iconAt(180, '#141414'))
await browser.close()
