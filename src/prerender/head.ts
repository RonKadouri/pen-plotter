import { ORIGIN, PAGES, type PageName } from '../i18n/pages'
import { STRUCTURED_DATA } from './structuredData'

const PICTURE = { path: '/og.png', width: 1200, height: 630, alt: 'The A1 mini pen plotter kit: a white mount, an orange pen carrier and a black pen' } as const

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const escape = (text: string): string => text.replace(/[&<>"]/g, (character) => ENTITIES[character] ?? character)

const meta = (kind: 'name' | 'property', key: string, content: string | number): string => `<meta ${kind}="${key}" content="${escape(String(content))}" />`

/** Inside a script element only "<" could end it early. */
const script = (data: object): string => `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`

/** Everything in the head that differs from page to page. */
export function headOf(page: PageName): string {
  const { title, description, path } = PAGES[page]
  const url = `${ORIGIN}${path}`
  const picture = `${ORIGIN}${PICTURE.path}`
  const names = [`<title>${escape(title)}</title>`, meta('name', 'description', description)]
  // An address that leads nowhere has nothing to share, and should not be found.
  if (page === 'missing') return [...names, meta('name', 'robots', 'noindex')].join('\n    ')
  return [
    ...names,
    `<link rel="canonical" href="${url}" />`,
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'penplotter.net'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:image', picture),
    meta('property', 'og:image:width', PICTURE.width),
    meta('property', 'og:image:height', PICTURE.height),
    meta('property', 'og:image:alt', PICTURE.alt),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', title),
    meta('name', 'twitter:description', description),
    meta('name', 'twitter:image', picture),
    ...STRUCTURED_DATA[page].map(script),
  ].join('\n    ')
}
