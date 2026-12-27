// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'
import { Failure } from './Failure'
import { site } from '../../i18n/site'

function Broken(): ReactNode {
  throw new Error('This part is broken')
}

beforeEach(() => {
  // React reports every caught error; the test expects it.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('stays out of the way while all is well', () => {
  render(<ErrorBoundary fallback={<p>Broken</p>}>All is well</ErrorBoundary>)
  expect(screen.getByText('All is well')).toBeInTheDocument()
})

test('says what happened and offers a fresh start instead of an empty page', () => {
  render(
      <ErrorBoundary fallback={<Failure />}>
        <Broken />
      </ErrorBoundary>
  )
  expect(screen.getByRole('alert')).toHaveTextContent(site.failure.text)
  expect(screen.getByRole('button', { name: site.failure.reload })).toBeInTheDocument()
})
