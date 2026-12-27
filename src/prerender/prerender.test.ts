import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { FAQ } from '../i18n/faq'
import { ORIGIN, PAGES, type PageName } from '../i18n/pages'
import { builtFiles, pageHtml } from './index'

const template = readFileSync('index.html', 'utf8')
const files = new Map(builtFiles(template).map(({ file, text }) => [file, text]))
const found: readonly [PageName, string][] = [
  ['home', 'index.html'],
  ['model', 'model/index.html'],
  ['tool', 'tool/index.html'],
  ['guide', 'guide/index.html'],
]
const htmlOf = (file: string): string => files.get(file) ?? ''
const NAMES: Readonly<Record<string, string>> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'" }
/** The words in the body, without the marks around them. */
const wordsOf = (html: string): string => html.slice(html.indexOf('<body>')).replace(/<[^>]+>/g, '').replace(/&(?:amp|lt|gt|quot|#x27);/g, (name) => NAMES[name] ?? name)
const dataOf = (html: string): readonly Record<string, unknown>[] => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(([, json = '']) => JSON.parse(json) as Record<string, unknown>)
/** Every value under one of these names, however deep. */
const valuesOf = (data: unknown, name: string): readonly unknown[] => (data && typeof data === 'object' ? Object.entries(data).flatMap(([key, value]) => (key === name ? [value] : valuesOf(value, name))) : [])

describe.each(found)('the page %s, before any script runs', (page, file) => {
  const html = htmlOf(file)

  test('has one heading and its text', () => {
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(wordsOf(html).length).toBeGreaterThan(500)
    expect(html).toContain(`<div id="root" data-page="${page}">`)
  })

  test('has its own name, description and address', () => {
    const { title, description, path } = PAGES[page]
    expect(html.match(/<title>/g)).toHaveLength(1)
    expect(html).toContain(`<title>${title}</title>`)
    expect(html).toContain(`<meta name="description" content="${description}" />`)
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}${path}" />`)
    expect(html).toContain(`<meta property="og:url" content="${ORIGIN}${path}" />`)
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />')
  })

  test('tells search engines nothing that is not true', () => {
    const data = dataOf(html)
    expect(data.length).toBeGreaterThan(0)
    for (const name of ['aggregateRating', 'review', 'offers']) expect(valuesOf(data, name)).toEqual([])
  })
})

test('titles and descriptions are all different', () => {
  const texts = Object.values(PAGES).flatMap(({ title, description }) => [title, description])
  expect(new Set(texts).size).toBe(texts.length)
})

test('the questions for search engines are the ones on the page, word for word', () => {
  const html = htmlOf('index.html')
  const asked = dataOf(html).find((data) => data['@type'] === 'FAQPage')
  expect(valuesOf(asked, 'text')).toEqual(FAQ.map(({ answer }) => answer))
  for (const { question, answer } of FAQ) {
    expect(wordsOf(html)).toContain(question)
    expect(wordsOf(html)).toContain(answer)
  }
})

test('so are the steps of the guide', () => {
  const html = htmlOf('guide/index.html')
  const steps = valuesOf(dataOf(html).find((data) => data['@type'] === 'HowTo'), 'text')
  expect(steps.length).toBeGreaterThan(20)
  for (const step of steps) expect(wordsOf(html)).toContain(step)
})

test('the page for wrong addresses stays out of search results', () => {
  const html = htmlOf('404.html')
  expect(html).toContain('<meta name="robots" content="noindex" />')
  expect(html).not.toContain('canonical')
  for (const href of ['/', '/model/', '/tool/', '/guide/', '/models/a1-mini-pen-mount.stl']) expect(html).toContain(`href="${href}"`)
})

test('the site map lists the pages that can be found, and nothing else', () => {
  const urls = [...htmlOf('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url)
  expect(urls).toEqual(found.map(([page]) => `${ORIGIN}${PAGES[page].path}`))
})

test('says so when index.html has no place for the pages', () => {
  expect(() => pageHtml('<html></html>', 'home')).toThrow('no place')
})
