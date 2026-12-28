/** The site's own address, for the tags that have to name it in full. */
export const ORIGIN = 'https://penplotter.net'

export type PageName = 'home' | 'model' | 'tool' | 'guide' | 'missing'

export interface PageText {
  /** Where it is on the site. */
  readonly path: string
  readonly title: string
  readonly description: string
}

/** What each page is called outside the page itself: in tabs, search results and shared links. */
export const PAGES: Readonly<Record<PageName, PageText>> = {
  home: {
    path: '/',
    title: 'Bambu Lab A1 mini pen plotter: printable mount and SVG to G-code',
    description: 'Turn a Bambu Lab A1 mini into a pen plotter with two printed parts and a STABILO point 88. The browser tool turns SVG, PNG and JPG files into G-code. Free and open source.',
  },
  model: {
    path: '/model/',
    title: 'A1 mini pen plotter model: mount and pen carrier | penplotter.net',
    description: 'How the A1 mini pen plotter kit fits together: a mount that replaces the front cover, a sliding pen carrier, and a STABILO point 88. Print settings and downloads.',
  },
  tool: {
    path: '/tool/',
    title: 'SVG and image to G-code for the A1 mini pen plotter | penplotter.net',
    description: 'Open an SVG, PNG or JPG, place it on the sheet, and save G-code for the Bambu Lab A1 mini pen plotter. Sketch, outline and hatching modes. Runs in your browser.',
  },
  guide: {
    path: '/guide/',
    title: 'A1 mini pen plotter setup: print, fit, calibrate, first drawing',
    description: 'Step by step: print the mount, test rings and pen carrier, fit them on the Bambu Lab A1 mini, run the height test and calibration, and draw your first file.',
  },
  missing: {
    path: '/404.html',
    title: 'Page not found | penplotter.net',
    description: 'There is no page at this address on penplotter.net.',
  },
}
