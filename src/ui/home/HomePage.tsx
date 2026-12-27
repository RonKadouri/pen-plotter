import { useLayoutEffect, type ReactNode } from 'react'
import { SiteHeader } from '../shared/SiteHeader'
import { SkipLink } from '../shared/SkipLink'
import { goToSection } from '../shared/useFreshScroll'
import { usePage } from '../shared/usePage'
import { FaqSection } from './FaqSection'
import { FilesSection } from './FilesSection'
import { FirstRunSection } from './FirstRunSection'
import { Footer } from './Footer'
import { Hero } from './Hero'
import { HowSection } from './HowSection'
import { KitSection } from './KitSection'
import { LeanSection } from './LeanSection'
import { PartsSection } from './PartsSection'
import { PictureSection } from './PictureSection'
import { PatternsSection } from './PatternsSection'

/** Where this page was when it was last left. */
let leftAt: number | null = null

const keepPlace = (): void => {
  leftAt = window.scrollY
}

/** A link such as #parts opens at that section, and coming back from the tool at the same place as before. */
function useScrollPlace(): void {
  useLayoutEffect(() => {
    if (goToSection()) return keepPlace
    if (leftAt !== null) window.scrollTo(0, leftAt)
    return keepPlace
  }, [])
}

export function HomePage(): ReactNode {
  usePage('home')
  useScrollPlace()
  return (
    <>
      <SkipLink />
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <Hero />
        <KitSection />
        <HowSection />
        <PartsSection />
        <LeanSection />
        <PictureSection />
        <PatternsSection />
        <FirstRunSection />
        <FilesSection />
        <FaqSection />
      </main>
      <Footer />
    </>
  )
}
