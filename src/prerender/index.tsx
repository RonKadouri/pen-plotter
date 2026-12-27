import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { App } from '../App'
import { ORIGIN, PAGES, type PageName } from '../i18n/pages'
import { StartAddress } from '../navigation'
import { ToolStandIn } from '../ui/tool/ToolStandIn'
import { headOf } from './head'

/** Where the page's own head goes in index.html. What is between the two marks is for the development server. */
const HEAD_SLOT = /<!--head-->[\s\S]*<!--\/head-->/
const ROOT_SLOT = '<div id="root"></div>'
/** React asks for the pictures at the top of a page before its content. That belongs in the head. */
const PRELOADS = /^(?:<link rel="preload"[^>]*>)+/

const PAGE_NAMES = Object.keys(PAGES) as readonly PageName[]

function contentOf(page: PageName): string {
  // The tool itself needs a browser, so its page holds what it says before the tool is there.
  if (page === 'tool') return renderToString(<ToolStandIn />)
  return renderToString(
    <StrictMode>
      <StartAddress value={PAGES[page].path}>
        <App />
      </StartAddress>
    </StrictMode>,
  )
}

/** One page as it is before any script runs. */
export function pageHtml(template: string, page: PageName): string {
  if (!HEAD_SLOT.test(template) || !template.includes(ROOT_SLOT)) throw new Error('index.html has no place for the content of a page')
  const content = contentOf(page)
  const [preloads = ''] = PRELOADS.exec(content) ?? []
  return template
    .replace(HEAD_SLOT, () => `${headOf(page)}${preloads}`)
    .replace(ROOT_SLOT, () => `<div id="root" data-page="${page}">${content.slice(preloads.length)}</div>`)
}

const fileOf = ({ path }: { readonly path: string }): string => `${path}${path.endsWith('/') ? 'index.html' : ''}`.slice(1)

const sitemap = (): string => {
  const urls = PAGE_NAMES.filter((page) => page !== 'missing').map((page) => `  <url><loc>${ORIGIN}${PAGES[page].path}</loc></url>\n`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('')}</urlset>\n`
}

export interface BuiltFile {
  /** Its path inside the built site. */
  readonly file: string
  readonly text: string
}

/** Every page with its content in it, and the list of them for search engines. */
export const builtFiles = (template: string): readonly BuiltFile[] => [
  ...PAGE_NAMES.map((page) => ({ file: fileOf(PAGES[page]), text: pageHtml(template, page) })),
  { file: 'sitemap.xml', text: sitemap() },
]
