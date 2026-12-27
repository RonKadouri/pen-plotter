import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './site'

const PICTURES = join(import.meta.dirname, '../src/ui/home/pictures')
/** The specification allows a second from moving the threshold to seeing the result. */
const THRESHOLD_LIMIT = 1000

test.beforeEach(async ({ page }) => {
  await page.goto('tool/')
})

for (const { file, mimeType, mode } of [
  { file: 'sketch.jpg', mimeType: 'image/jpeg', mode: 'Sketch' },
  { file: 'logo.png', mimeType: 'image/png', mode: 'Logo' },
  { file: 'shading.jpg', mimeType: 'image/jpeg', mode: 'Photo' },
]) {
  test(`reads ${file} as a ${mode.toLowerCase()} and finds its lines`, async ({ page }) => {
    await page.locator('input[type="file"]').first().setInputFiles({ name: file, mimeType, buffer: await readFile(join(PICTURES, file)) })
    await expect(page.getByText('All 13 checks passed.')).toBeVisible()
    await expect(page.getByRole('radio', { name: mode, exact: true })).toBeChecked()
  })
}

test.describe('against the clock', () => {
  // Something else on the computer can make one try late, but not three.
  test.describe.configure({ retries: 2 })

  test('follows the threshold in less than a second', async ({ page }) => {
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'sketch.jpg', mimeType: 'image/jpeg', buffer: await readFile(join(PICTURES, 'sketch.jpg')) })
    await expect(page.getByText('All 13 checks passed.')).toBeVisible()
    const length = page.locator('dl > div', { hasText: 'total length' }).locator('dd')
    const before = await length.textContent()

    const slider = page.getByRole('slider', { name: 'Threshold' })
    await slider.focus()
    const started = Date.now()
    await slider.fill('30')
    await expect(length).not.toHaveText(before ?? '', { timeout: THRESHOLD_LIMIT })
    expect(Date.now() - started).toBeLessThan(THRESHOLD_LIMIT)
  })
})
