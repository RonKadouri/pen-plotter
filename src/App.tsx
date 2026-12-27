import { lazy, Suspense, type ReactNode } from 'react'
import { useAddress } from './navigation'
import { parseRoute } from './router'
import { GuidePage } from './ui/guide/GuidePage'
import { HomePage } from './ui/home/HomePage'
import { MissingPage } from './ui/missing/MissingPage'
import { ModelPage } from './ui/model/ModelPage'
import { ErrorBoundary } from './ui/shared/ErrorBoundary'
import { Failure } from './ui/shared/Failure'
import { ToolStandIn } from './ui/tool/ToolStandIn'

/** The tool and everything it calculates with load only when somebody opens it. */
const ToolPage = lazy(() => import('./ui/tool/ToolPage'))

export function App(): ReactNode {
  const route = parseRoute(useAddress())
  return (
    // One for each page, so the other one still opens when this one breaks.
    <ErrorBoundary key={route.page} fallback={<Failure />}>
      {route.page === 'home' && <HomePage />}
      {route.page === 'model' && <ModelPage />}
      {route.page === 'guide' && <GuidePage />}
      {route.page === 'missing' && <MissingPage />}
      {route.page === 'tool' && (
        <Suspense fallback={<ToolStandIn isOpening />}>
          <ToolPage route={route} />
        </Suspense>
      )}
    </ErrorBoundary>
  )
}
