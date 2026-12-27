import { readFile } from 'node:fs/promises'
import { expect, test } from './site'

const PAGES = [
  { path: '', heading: 'Bambu Lab A1 mini pen plotter', words: 'Pull the mount off, click the front cover back on' },
  { path: 'model/', heading: 'Two printed parts hold the pen', words: 'It uses the cover’s own hooks' },
  { path: 'tool/', heading: 'From drawing to G-code', words: 'a photo becomes hatching' },
  { path: 'guide/', heading: 'Setting up the A1 mini pen plotter', words: 'Slide the rings into the mount one by one' },
] as const

const SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="40mm" viewBox="0 0 40 40"><rect width="40" height="40" fill="none" stroke="black"/></svg>'

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  for (const { path, heading, words } of PAGES) {
    test(`"/${path}" can be read`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await expect(page.getByText(words).first()).toBeAttached()
    })
  }
})

test('every page finds all of its files, and stays as it was when its scripts start', async ({ page, baseURL }) => {
  const lost: string[] = []
  page.on('response', (response) => response.status() >= 400 && lost.push(response.url()))
  for (const { path, heading } of PAGES) {
    await page.goto(path, { waitUntil: 'networkidle' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://penplotter.net/${path}`)
  }
  expect(lost, baseURL).toEqual([])
})

for (const [old, now, words] of [
  ['#/model', 'model/', 'Two printed parts hold the pen'],
  ['#/tool', 'tool/', 'Drop a drawing on the paper.'],
  ['#/tool?template=contours', 'tool/?template=contours', 'All 13 checks passed.'],
  ['#/tool?height', 'tool/?height', 'All 13 checks passed.'],
  ['#/tool?calibrate', 'tool/?calibrate', 'All 13 checks passed.'],
] as const) {
  test(`the old address "/${old}" still opens the same thing`, async ({ page, baseURL }) => {
    let loads = 0
    page.on('request', (request) => (loads += Number(request.isNavigationRequest())))
    await page.goto(`./${old}`)
    await expect(page.getByText(words).first()).toBeVisible()
    await expect(page).toHaveURL(`${baseURL}${now}`)
    expect(loads).toBe(1)
  })
}

test('an old address also works while the site is open', async ({ page, baseURL }) => {
  await page.goto('./')
  await page.evaluate(() => (window.location.hash = '#/tool?template=moons'))
  await expect(page.getByText('All 13 checks passed.')).toBeVisible()
  await expect(page).toHaveURL(`${baseURL}tool/?template=moons`)
})

test('a drawing in the tool is still there after a look at the guide', async ({ page }) => {
  await page.goto('tool/')
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'square.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SQUARE) })
  await expect(page.getByText('All 13 checks passed.')).toBeVisible()

  await page.getByText('About this tool').click()
  await page.getByRole('link', { name: 'Read the setup guide' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Setting up the A1 mini pen plotter' })).toBeVisible()
  await page.locator('#draw').getByRole('link', { name: 'Open the tool' }).click()
  await expect(page.getByText('All 13 checks passed.')).toBeVisible()
  await expect(page.locator('summary').filter({ hasText: 'square' })).toBeVisible()
})

test('a menu link leads to its section from any page', async ({ page }) => {
  for (const from of ['model/', 'guide/', './']) {
    await page.goto(from)
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Patterns' }).click()
    await expect(page.locator('#templates').getByRole('heading', { level: 2 })).toBeInViewport()
  }
})

test('an address that leads nowhere says so, and leads on', async ({ page, request }) => {
  expect((await request.get('nothing/here')).status()).toBe(404)
  await page.route('**/nothing/here', async (route) => route.fulfill({ status: 200, contentType: 'text/html', body: await readFile('dist/404.html') }))
  await page.goto('nothing/here')
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Guide' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Setting up the A1 mini pen plotter' })).toBeVisible()
})

test('the files for search engines and shared links are there', async ({ request }) => {
  for (const [file, type] of [['robots.txt', 'text/plain'], ['sitemap.xml', 'application/xml'], ['llms.txt', 'text/plain'], ['og.png', 'image/png'], ['favicon.ico', 'image/x-icon'], ['apple-touch-icon.png', 'image/png']] as const) {
    const answer = await request.get(file)
    expect(answer.status(), file).toBe(200)
    expect(answer.headers()['content-type'], file).toContain(type)
  }
  const picture = await (await request.get('og.png')).body()
  expect([picture.readUInt32BE(16), picture.readUInt32BE(20)]).toEqual([1200, 630])
})

test('a page that was scrolled before its scripts came is not moved by them', async ({ page }) => {
  let arrive: () => void = () => undefined
  const scripts = new Promise<void>((resolve) => (arrive = resolve))
  await page.route('**/assets/index-*.js', async (route) => {
    await scripts
    await route.continue()
  })
  await page.goto('guide/', { waitUntil: 'commit' })
  await page.locator('#back').waitFor()
  await page.evaluate(() => window.scrollTo(0, 1200))
  arrive()
  await expect.poll(() => page.evaluate(() => Object.keys(document.querySelector('h1') ?? {}).length)).toBeGreaterThan(0)
  await page.waitForLoadState('networkidle')
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1100)
})

test('an address with a section opens there on every page', async ({ page }) => {
  for (const [path, section] of [['guide/', '#draw'], ['model/', '#details'], ['./', '#faq']] as const) {
    await page.goto('about:blank')
    await page.goto(`${path}${section}`, { waitUntil: 'networkidle' })
    await expect(page.locator(section).getByRole('heading', { level: 2 })).toBeInViewport()
  }
})
