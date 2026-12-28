import { expect, test } from './site'

test('is an English page with one drawing at its top', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bambu Lab A1 mini pen plotter')
  await expect(page.getByRole('img', { name: /put together/ })).toBeVisible()
})

test('shows the parts in another position, and turns them with the knob', async ({ page }) => {
  await page.goto('./')
  const parts = page.locator('#parts')
  await parts.scrollIntoViewIfNeeded()
  await expect(parts).toContainText('below the nozzle')
  await parts.getByRole('button', { name: 'Previous position' }).click()
  await expect(parts).toContainText('above the nozzle')

  // A computer without a graphics card shows a flat drawing, and the knob stays off.
  const knob = parts.getByRole('slider', { name: 'Turn the model' })
  await expect(parts.locator('[data-status="ready"], [data-status="unavailable"]')).toBeAttached()
  if (await knob.isDisabled()) return
  await knob.focus()
  await page.keyboard.press('ArrowRight')
  await expect(knob).toHaveValue('39')
})

test('leads to the tool and back to the same place', async ({ page }) => {
  await page.goto('./')
  const template = page.locator('#templates').getByRole('link').first()
  await template.scrollIntoViewIfNeeded()
  const place = await page.evaluate(() => window.scrollY)
  await template.click()

  await expect(page.getByRole('heading', { level: 1, name: 'From drawing to G-code' })).toBeAttached()
  await expect(page.getByText('All 13 checks passed.')).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bambu Lab A1 mini pen plotter')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(place - 200)
})

test('leads to the page about the model, with every picture in place', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('navigation').getByRole('link', { name: 'The model' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Two printed parts hold the pen' })).toBeVisible()
  await expect(page).toHaveTitle(/^A1 mini pen plotter model/)
  const pictures = page.locator('main img')
  await expect(pictures).toHaveCount(10)
  for (const picture of await pictures.all()) {
    await picture.scrollIntoViewIfNeeded()
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  }
})

test('offers model files that are really there', async ({ page, request, baseURL }) => {
  await page.goto('./')
  const links: string[] = []
  for (const dots of ['1 dot', '2 dots', '3 dots', '4 dots']) {
    await page.getByText(dots, { exact: true }).click()
    links.push(...(await page.locator('a[download][href*="models/"]').evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href))))
  }
  // The mount, the rings, four carriers and the clips, all but the mount in two kinds.
  expect(new Set(links).size).toBe(13)
  expect(new Set(links.map((link) => link.split('.').at(-1)))).toEqual(new Set(['stl', '3mf']))
  for (const link of new Set(links)) {
    expect(link.startsWith(baseURL ?? '')).toBe(true)
    const answer = await request.get(link)
    expect(answer.ok()).toBe(true)
    expect((await answer.body()).length).toBeGreaterThan(10_000)
  }
})

test('turns the sample pictures into lines, and leaves the slider to the visitor', async ({ page }) => {
  await page.goto('./')
  const section = page.locator('#picture')
  await section.scrollIntoViewIfNeeded()
  const slider = section.getByRole('slider', { name: 'How much of the picture is drawn' })
  await expect(slider).toBeEnabled()

  await slider.focus()
  await page.keyboard.press('End')
  await expect(slider).toHaveValue('100')

  await section.getByText('Shading', { exact: true }).click()
  await expect(section.getByRole('img', { name: /rendering of the mount/ })).toBeVisible()
  await expect(slider).toBeEnabled()
})

test('shows every section without animation when less motion is wanted', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  for (const id of ['parts', 'lean', 'picture', 'templates', 'first-run', 'files']) {
    const heading = page.locator(`#${id}`).getByRole('heading', { level: 2 })
    await heading.scrollIntoViewIfNeeded()
    await expect(heading).toBeInViewport()
  }
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

  test('never scrolls sideways', async ({ page }) => {
    for (const path of ['./', './model/', './guide/', './404.html', './tool/?template=moons', './tool/?template=cubes']) {
      await page.goto(path)
      await expect(page.locator('#main')).toBeAttached()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })
})
