import { FAQ } from '../i18n/faq'
import { guide } from '../i18n/guide'
import { ORIGIN, PAGES, type PageName } from '../i18n/pages'
import { site } from '../i18n/site'

type Thing = Readonly<Record<string, unknown>>

const CONTEXT = 'https://schema.org'
const urlOf = (page: PageName): string => `${ORIGIN}${PAGES[page].path}`

const website: Thing = { '@context': CONTEXT, '@type': 'WebSite', name: 'penplotter.net', url: urlOf('home') }

const software: Thing = {
  '@context': CONTEXT,
  '@type': 'SoftwareApplication',
  name: 'penplotter.net tool',
  description: PAGES.tool.description,
  applicationCategory: 'DesignApplication',
  operatingSystem: 'Any (web browser)',
  url: urlOf('tool'),
  license: 'https://opensource.org/license/mit',
  isAccessibleForFree: true,
  author: { '@type': 'Person', name: 'Ron Kadouri' },
}

const questions: Thing = {
  '@context': CONTEXT,
  '@type': 'FAQPage',
  mainEntity: FAQ.map(({ question, answer }) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })),
}

const howTo: Thing = {
  '@context': CONTEXT,
  '@type': 'HowTo',
  name: guide.title,
  description: guide.lead,
  // What to have ready is not a step.
  step: guide.sections
    .filter(({ id }) => id !== 'need')
    .map(({ id, title, points }) => ({ '@type': 'HowToStep', name: title, url: `${urlOf('guide')}#${id}`, itemListElement: points.map((text) => ({ '@type': 'HowToDirection', text })) })),
}

const breadcrumbs = (page: 'model' | 'tool' | 'guide'): Thing => ({
  '@context': CONTEXT,
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: site.nav.homePage, item: urlOf('home') },
    { '@type': 'ListItem', position: 2, name: site.nav[page], item: urlOf(page) },
  ],
})

/** What each page tells search engines about itself, made from the words that are on it. */
export const STRUCTURED_DATA: Readonly<Record<PageName, readonly Thing[]>> = {
  home: [website, software, questions],
  model: [breadcrumbs('model')],
  tool: [breadcrumbs('tool')],
  guide: [howTo, breadcrumbs('guide')],
  missing: [],
}
