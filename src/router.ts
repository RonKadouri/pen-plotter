import { ORIGIN, PAGES } from './i18n/pages'

/** The pages of the site, each at a path of its own. Plain hashes such as #parts stay ordinary in-page links. */
export type Route =
  | { readonly page: 'home' }
  | { readonly page: 'model' }
  | { readonly page: 'guide' }
  | { readonly page: 'missing' }
  | { readonly page: 'tool'; readonly template: string | null; readonly calibrate: boolean; readonly testHeight?: true }

export const HOME_HREF = PAGES.home.path
/** Why the printed parts look the way they do. */
export const MODEL_HREF = PAGES.model.path
export const GUIDE_HREF = PAGES.guide.path
const TOOL_HREF = PAGES.tool.path

/** A section of the project page, from any page. */
export const sectionHref = (id: 'parts' | 'templates' | 'first-run' | 'files'): string => `${HOME_HREF}#${id}`

/** The pages used to be behind the hash, as in "/#/tool?height". Links from then still open the same thing. */
export function modernAddress(address: string): string {
  const { hash } = new URL(address, ORIGIN)
  if (!hash.startsWith('#/')) return address
  const [path = '', query] = hash.slice(1).split('?')
  const isTo = (href: string): boolean => `${path}/`.startsWith(href)
  if (isTo(MODEL_HREF)) return MODEL_HREF
  if (!isTo(TOOL_HREF)) return HOME_HREF
  return query ? `${TOOL_HREF}?${query}` : TOOL_HREF
}

export function parseRoute(address: string): Route {
  const { pathname, searchParams } = new URL(modernAddress(address), ORIGIN)
  const path = pathname.replace(/index\.html$/, '').replace(/\/*$/, '/')
  if (path === HOME_HREF) return { page: 'home' }
  if (path === MODEL_HREF) return { page: 'model' }
  if (path === GUIDE_HREF) return { page: 'guide' }
  if (path !== TOOL_HREF) return { page: 'missing' }
  return { page: 'tool', template: searchParams.get('template'), calibrate: searchParams.has('calibrate'), ...(searchParams.has('height') ? { testHeight: true } : {}) }
}

export interface ToolTarget {
  readonly template?: string
  readonly calibrate?: boolean
  readonly testHeight?: boolean
}

export function toolHref({ template, calibrate = false, testHeight = false }: ToolTarget = {}): string {
  if (template !== undefined) return `${TOOL_HREF}?template=${encodeURIComponent(template)}`
  if (testHeight) return `${TOOL_HREF}?height`
  return calibrate ? `${TOOL_HREF}?calibrate` : TOOL_HREF
}
