import { test as base, expect } from '@playwright/test'
import { servePages } from './pagesServer'

export { expect }

/** Serves the built site to every test, and fails a test in which the page reported an error. */
export const test = base.extend<object, { readonly siteUrl: string }>({
  siteUrl: [
    // Playwright reads the needed fixtures from this pattern, also when there are none.
    // oxlint-disable-next-line no-empty-pattern
    async ({}, provide) => {
      const { url, server } = await servePages('dist')
      await provide(url)
      server.closeAllConnections()
      server.close()
    },
    { scope: 'worker' },
  ],
  baseURL: async ({ siteUrl }, provide) => provide(siteUrl),
  page: async ({ page }, provide) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text())
    })
    await provide(page)
    expect(problems).toEqual([])
  },
})
