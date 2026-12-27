import { readFile } from 'node:fs/promises'
import type { Locator, Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import { drawnLines, extentOf } from './penPath'
import { expect, test } from './site'

const TOOL = 'tool/'

/** A 100 mm square with a short line in its top-left corner, so a flipped drawing shows. */
const MARKED_SQUARE = `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="none" stroke="#000"/>
  <line x1="10" y1="10" x2="30" y2="10" stroke="#000"/>
</svg>`

const svgFile = (content: string, name = 'square.svg') => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(content) })

/** One part of the panel. Two of them measure from the edges of the sheet, so a label alone is not enough. */
const groupOf = (page: Page, name: string): Locator => page.locator('details', { has: page.getByRole('heading', { name, exact: true }) })
const openGroup = (page: Page, name: string): Promise<void> => groupOf(page, name).locator('> summary').click()

async function openFile(page: Page, file: { readonly name: string; readonly mimeType: string; readonly buffer: Buffer }): Promise<void> {
  await page.locator('input[type="file"]').first().setInputFiles(file)
}

const passed = (page: Page): Locator => page.getByText('All 13 checks passed.')

/** Goes through the reminders and returns the file that was saved. */
async function save(page: Page, choice?: 'Dry run'): Promise<{ readonly name: string; readonly gcode: string }> {
  await page.getByRole('button', { name: 'Save for microSD card' }).click()
  const dialog = page.getByRole('dialog')
  if (choice) await dialog.getByText(choice, { exact: true }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Save', exact: true }).click()])
  await expect(dialog).toBeHidden()
  return { name: download.suggestedFilename(), gcode: await readFile(await download.path(), 'utf8') }
}

test.beforeEach(async ({ page }) => {
  await page.goto(TOOL)
  await expect(page.getByRole('region', { name: 'Preview' })).toBeVisible()
})

test('draws a square at its true size, the right way up', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  const { name, gcode } = await save(page)

  expect(name).toBe('square.gcode')
  const lines = drawnLines(gcode)
  const { width, height, left, front } = extentOf(lines)
  expect(width).toBeCloseTo(100, 1)
  expect(height).toBeCloseTo(100, 1)

  const mark = lines.find((line) => line.points.length === 2)
  const [from, to] = [...(mark?.points ?? [])].toSorted(([a], [b]) => a - b)
  // Up on the paper is away from you, so the mark is near the far left corner.
  expect(from?.[0]).toBeCloseTo(left + 10, 1)
  expect(to?.[0]).toBeCloseTo(left + 30, 1)
  expect(from?.[1]).toBeCloseTo(front + 90, 1)
})

test('writes a file that never heats, never feeds and waits for the pen', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  const { gcode } = await save(page)

  const commands = gcode.split('\n').map((line) => (line.split(';')[0] ?? '').trim()).filter(Boolean)
  expect(commands.filter((command) => /[ET]-?\d/.test(command))).toEqual([])
  expect(commands.filter((command) => /^M1(04|40|06)/.test(command) && !/ S0$/.test(command))).toEqual([])
  expect(commands.filter((command) => command.startsWith('G28'))).toEqual(['G28'])
  expect(commands.indexOf('M400 U1')).toBeGreaterThan(commands.indexOf('G28'))
  expect(commands.findIndex((command) => /Z10\b/.test(command))).toBeGreaterThan(commands.indexOf('M400 U1'))
})

test('goes through the reminders before saving', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  await page.getByRole('button', { name: 'Save for microSD card' }).click()

  const dialog = page.getByRole('dialog', { name: /you press start/ })
  await expect(dialog).toContainText('The pen is parked before homing: the rib is in the notch')
  await expect(dialog).toContainText('the height test without the pen carrier, the height test with the pen, the calibration file, then a drawing')
  await expect(dialog).toContainText('take the mount off')

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Save for microSD card' })).toBeFocused()
})

test('raises a dry run by 10 mm and changes nothing else', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  const real = await save(page)
  const dry = await save(page, 'Dry run')

  expect(dry.name).toBe('square-dry.gcode')
  expect(drawnLines(dry.gcode)).toEqual([])
  const [low, high] = [extentOf(drawnLines(real.gcode)), extentOf(drawnLines(dry.gcode, 10))]
  expect(high.left).toBeCloseTo(low.left, 1)
  expect(high.front).toBeCloseTo(low.front, 1)
  expect(high.width).toBeCloseTo(low.width, 1)
})

test('packs the same file for Bambu Studio, with a picture of the drawing', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  const { gcode } = await save(page)

  await page.getByRole('button', { name: 'Save for Bambu Studio' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('then Open Project')
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Save', exact: true }).click()])
  await expect(dialog).toBeHidden()
  expect(download.suggestedFilename()).toBe('square.gcode.3mf')

  const files = unzipSync(await readFile(await download.path()))
  expect(new TextDecoder().decode(files['Metadata/plate_1.gcode'])).toBe(gcode)
  const picture = Buffer.from(files['Metadata/plate_1.png'] ?? []).toString('base64')
  const { size, square, inside } = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const context = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d')
    if (!context) throw new Error('no canvas')
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, image.width, image.height).data
    const inked = Array.from({ length: image.width * image.height }, (_, i) => i).filter((i) => (pixels[4 * i + 2] ?? 255) < 128)
    const points = inked.map((i) => ({ x: i % image.width, y: Math.floor(i / image.width) }))
    const [left, right] = [Math.min(...points.map(({ x }) => x)), Math.max(...points.map(({ x }) => x))]
    const [top, bottom] = [Math.min(...points.map(({ y }) => y)), Math.max(...points.map(({ y }) => y))]
    const isInside = ({ x, y }: { x: number; y: number }): boolean => x > left + 9 && x < right - 9 && y > top + 9 && y < bottom - 9
    return { size: image.width, square: { left, right, top, bottom }, inside: points.filter(isInside) }
  }, picture)
  expect(size).toBe(512)
  // 100 mm of a bed of 180 mm, with the mark near its top left corner as in the drawing.
  expect(square.right - square.left).toBeGreaterThan(280)
  expect(square.right - square.left).toBeLessThan(290)
  expect(inside.length).toBeGreaterThan(20)
  expect(inside.every(({ x, y }) => x < (square.left + square.right) / 2 && y < (square.top + square.bottom) / 2)).toBe(true)
})

test('a double click on a save button does not skip the reminders', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  const downloads: string[] = []
  page.on('download', (download) => downloads.push(download.suggestedFilename()))

  for (const name of ['Save for Bambu Studio', 'Save for microSD card']) {
    const box = await page.getByRole('button', { name }).boundingBox()
    if (!box) throw new Error('The button is not on the page')
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.click(x, y)
    await page.waitForTimeout(150)
    await page.mouse.click(x, y)
    await page.waitForTimeout(600)
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'false')
  }
  expect(downloads).toEqual([])
})

test('names what it could not draw', async ({ page }) => {
  await openFile(page, svgFile('<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="50mm" viewBox="0 0 50 50"><circle cx="25" cy="25" r="20"/><text x="5" y="20">hello</text></svg>', 'words.svg'))
  await expect(page.getByRole('heading', { name: 'What did not come through' })).toBeVisible()
  await expect(passed(page)).toBeVisible()
})

test('explains a file it cannot open, and keeps the drawing that was there', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  await openFile(page, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') })
  await expect(page.getByText('You can open SVG, PNG or JPG files.')).toBeVisible()
  await expect(passed(page)).toBeVisible()
})

test('refuses a file that would heat the nozzle, and shows the line', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  await openGroup(page, 'Pen profile')
  await page.getByText('Start and end of the file').click()
  const start = page.getByRole('textbox', { name: 'Start of the file', exact: true })
  await start.fill((await start.inputValue()).replace('M104 S0', 'M104 S200'))

  await expect(page.getByText('Saving is blocked.')).toBeVisible()
  await expect(page.getByRole('figure', { name: 'The refused lines in the file' })).toContainText('M104 S200')
  await expect(page.getByRole('button', { name: 'Save for microSD card' })).toBeDisabled()

  await page.getByRole('button', { name: 'Back to the model’s values' }).click()
  await expect(passed(page)).toBeVisible()
})

test('moves the drawing by hand and with the arrow keys', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE.replaceAll('100mm', '50mm')))
  await expect(passed(page)).toBeVisible()
  const left = groupOf(page, 'Drawing').getByLabel('From the sheet’s left')
  const front = groupOf(page, 'Drawing').getByLabel('From the sheet’s front')
  const [startLeft, startFront] = [Number(await left.inputValue()), Number(await front.inputValue())]

  const drawing = page.getByRole('application', { name: /The drawing/ })
  await drawing.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowUp')
  await expect(left).toHaveValue(String(startLeft + 1))
  await expect(front).toHaveValue(String(startFront + 10))

  const box = await drawing.boundingBox()
  if (!box) throw new Error('The drawing is not on screen')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 30, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  expect(Number(await left.inputValue())).toBeLessThan(startLeft)
  await expect(passed(page)).toBeVisible()
})

test('takes a drawing that is dropped anywhere on the page', async ({ page }) => {
  await page.evaluate((content) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([content], 'dropped.svg', { type: 'image/svg+xml' }))
    for (const type of ['dragenter', 'dragover', 'drop']) document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }))
  }, MARKED_SQUARE)
  await expect(passed(page)).toBeVisible()
  await expect(page.getByText('dropped', { exact: true })).toBeVisible()
})

test('turns a measured dot into a new pen offset and keeps it for the next visit', async ({ page }) => {
  await page.getByRole('button', { name: 'Calibration file' }).click()
  await expect(passed(page)).toBeVisible()
  const { name, gcode } = await save(page)
  expect(name).toBe('calibration.gcode')
  const square = extentOf(drawnLines(gcode))
  expect(square.width).toBeCloseTo(50, 1)
  expect(square.height).toBeCloseTo(50, 1)

  await openGroup(page, 'Calibration')
  const measured = groupOf(page, 'Calibration').getByLabel('From the sheet’s left')
  // The dot landed 1.5 mm further to the right than it should have.
  await measured.fill(String(Number(await measured.inputValue()) + 1.5))
  await page.getByRole('button', { name: 'Update the profile' }).click()
  await expect(page.getByText(/The profile is updated/)).toBeVisible()

  await page.reload()
  await openGroup(page, 'Pen profile')
  await expect(page.getByLabel('Offset to the right')).toHaveValue('1.5')

  // The same measurement again is still the same measurement.
  await openGroup(page, 'Calibration')
  await page.getByRole('button', { name: 'Update the profile' }).click()
  await expect(page.getByText(/The profile is updated/)).toBeVisible()
  await expect(page.getByLabel('Offset to the right')).toHaveValue('1.5')
})

test('finds the contact height with the height test, and draws at the height that follows from it', async ({ page }) => {
  await page.goto('./')
  await page.locator('#first-run').getByRole('link', { name: 'Open the height test' }).click()
  await expect(passed(page)).toBeVisible()
  const { name, gcode } = await save(page)
  expect(name).toBe('height-test.gcode')
  await page.reload()
  await expect(page.getByText('The height test is on screen, ready to save.')).toBeVisible()
  const lineHeights = gcode.split('\n').flatMap((line, i, all) => (/^G1 X\S+ Y\S+ F1800/.test(line) ? [/ Z([\d.]+)/.exec(all.slice(0, i).findLast((one) => / Z/.test(one)) ?? '')?.[1]] : []))
  expect(lineHeights).toEqual(['15', '14.5', '14', '13.5', '13', '12.5', '12', '11.5', '11', '10.5', '10', '9.5', '9'])

  await page.getByLabel('Visible lines').fill('13')
  await expect(page.getByText(/The pen carrier is not seated right/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save to the pen profile' })).toBeDisabled()
  await page.getByLabel('Visible lines').fill('9')
  await page.getByRole('button', { name: 'Save to the pen profile' }).click()

  await page.getByRole('button', { name: 'Back to the drawing' }).click()
  await page.reload()
  await openGroup(page, 'Pen profile')
  await expect(page.getByLabel('Contact height')).toHaveValue('13')
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  const drawing = await save(page)
  expect(drawing.gcode).toMatch(/^G1 Y\S+ Z11 /m)
  expect(drawing.gcode).toMatch(/^G1 Z17 /m)
})

test('saves only dry runs after a height test that shows the carrier is not seated right, until there is a count', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await expect(passed(page)).toBeVisible()
  await openGroup(page, 'Height test')
  await page.getByLabel('Visible lines').fill('0')

  await page.getByRole('button', { name: 'Save for microSD card' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('only a dry run can be saved')
  await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Escape')
  expect((await save(page, 'Dry run')).name).toBe('square-dry.gcode')

  await page.getByLabel('Visible lines').fill('7')
  await page.getByRole('button', { name: 'Save to the pen profile' }).click()
  await expect(passed(page)).toBeVisible()
  expect((await save(page)).name).toBe('square.gcode')
})

test('saves the pen profile to a file and reads it back', async ({ page }) => {
  await openGroup(page, 'Pen profile')
  await page.getByLabel('Offset to the front').fill('14.2')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save profile' }).click()])
  const profile = await readFile(await download.path())

  await page.getByRole('button', { name: 'Back to the model’s values' }).click()
  await expect(page.getByLabel('Offset to the front')).toHaveValue('15')

  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Load profile').click()])
  await chooser.setFiles({ name: 'pen-profile.json', mimeType: 'application/json', buffer: profile })
  await expect(page.getByLabel('Offset to the front')).toHaveValue('14.2')
})

test('keeps the work for someone who looks at the project page and comes back', async ({ page }) => {
  await openFile(page, svgFile(MARKED_SQUARE))
  await page.getByLabel('Width', { exact: true }).fill('60')
  await expect(passed(page)).toBeVisible()
  const { gcode } = await save(page)

  await page.getByRole('banner').getByRole('link').first().click()
  await expect(page.getByRole('region', { name: 'Preview' })).toBeHidden()
  await page.goBack()

  await expect(page.getByText('square', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('60')
  await expect(passed(page)).toBeVisible()
  expect(drawnLines((await save(page)).gcode)).toEqual(drawnLines(gcode))
})

test('plots a pattern that comes with the site', async ({ page }) => {
  await page.getByRole('button', { name: 'Hilbert curve' }).click()
  await expect(passed(page)).toBeVisible()
  await expect(page).toHaveURL(/template=hilbert$/)
  const { name, gcode } = await save(page)
  expect(name).toBe('hilbert.gcode')
  expect(extentOf(drawnLines(gcode)).width).toBeGreaterThan(100)

  await page.reload()
  await expect(passed(page)).toBeVisible()
})

test('fills the whole bed of the larger printer, and says nobody has tried it yet', async ({ page }) => {
  await openGroup(page, 'Printer')
  await groupOf(page, 'Printer').getByText('A1, not tested', { exact: true }).click()
  await openGroup(page, 'Paper')
  await groupOf(page, 'Paper').getByText('Largest sheet').click()
  // Wider than the A1 mini can reach at all.
  await openFile(page, svgFile('<svg xmlns="http://www.w3.org/2000/svg" width="230mm" height="200mm" viewBox="0 0 230 200"><rect width="230" height="200" fill="none" stroke="#000"/></svg>'))
  await expect(passed(page)).toBeVisible()
  await page.getByRole('button', { name: 'Save for microSD card' }).click()
  await expect(page.getByRole('dialog').getByText(/not.*(tested|tried)/i)).toBeVisible()
  await page.keyboard.press('Escape')

  const { name, gcode } = await save(page)
  expect(name).toBe('square-a1.gcode')
  const { width, height } = extentOf(drawnLines(gcode))
  expect(width).toBeCloseTo(230, 1)
  expect(height).toBeCloseTo(200, 1)

  await page.reload()
  await openGroup(page, 'Printer')
  await expect(groupOf(page, 'Printer').getByRole('radio', { name: 'A1, not tested', exact: true })).toBeChecked()
})

test('two tabs: what is measured in one is used in the other, and never written back', async ({ page, context }) => {
  const other = await context.newPage()
  await other.goto(TOOL)
  await expect(other.getByRole('region', { name: 'Preview' })).toBeVisible()
  // The second tab has its own drawing, and hears about the rest.
  await openFile(other, svgFile(MARKED_SQUARE))
  await expect(passed(other)).toBeVisible()

  await openGroup(page, 'Height test')
  await page.getByLabel('Visible lines').fill('9')
  await page.getByRole('button', { name: 'Save to the pen profile' }).click()
  await openGroup(other, 'Pen profile')
  await expect(other.getByLabel('Contact height')).toHaveValue('13')
  await expect(passed(other)).toBeVisible()
  const { name, gcode } = await save(other)
  expect(name).toBe('square.gcode')
  expect(gcode).toMatch(/^G1 Y\S+ Z11 /m)
  expect(gcode).toMatch(/^G1 Z17 /m)

  // The offsets are measured in the first, with a second calibration file, and its dot is entered in the other.
  const measure = async (tab: Page, right: number, back: number): Promise<void> => {
    if (!(await tab.getByLabel('Offset to the right').isVisible())) await openGroup(tab, 'Pen profile')
    const group = groupOf(tab, 'Calibration')
    if (!(await group.getByRole('button', { name: 'Update the profile' }).isVisible())) await openGroup(tab, 'Calibration')
    for (const [label, change] of [['From the sheet’s left', right], ['From the sheet’s front', back]] as const) {
      const field = group.getByLabel(label)
      await field.fill(String(Number(await field.inputValue()) + change))
    }
    await group.getByRole('button', { name: 'Update the profile' }).click()
  }
  const offsets = async (tab: Page): Promise<readonly string[]> => [await tab.getByLabel('Offset to the right').inputValue(), await tab.getByLabel('Offset to the front').inputValue()]
  await page.getByRole('button', { name: 'Calibration file' }).click()
  await expect(passed(page)).toBeVisible()
  await save(page)
  await measure(page, 2.3, 2.4)
  expect(await offsets(page)).toEqual(['2.3', '12.6'])
  await expect(passed(page)).toBeVisible()
  await save(page)
  await expect(other.getByLabel('Offset to the right')).toHaveValue('2.3')
  await measure(other, 0.1, -0.07)
  expect(await offsets(other)).toEqual(['2.4', '12.67'])

  // A small change keeps the rest, in both.
  await other.getByLabel('Line width').fill('0.6')
  await expect(page.getByLabel('Line width')).toHaveValue('0.6')
  expect(await offsets(page)).toEqual(['2.4', '12.67'])
  await expect(page.getByLabel('Contact height')).toHaveValue('13')
  await expect(passed(other)).toBeVisible()
})
