import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { checkProfile } from '../../core/profileFile'
import { createPlotWorker, type JobOutput } from '../../pipeline'
import { dateToday } from './format'
import { createJobRunner, IDLE, jobRequest, type JobReport, type JobRunner } from './jobRunner'
import type { ToolState } from './state'

export interface Job {
  readonly report: JobReport
  readonly retry: () => void
  /** The shown file again with every height raised. Fails when there is no file. */
  readonly makeDryRun: () => Promise<JobOutput>
}

/** Writes and checks the file for the current settings, away from the page's own thread. */
export function useJob(state: ToolState): Job {
  const [report, setReport] = useState(IDLE)
  const runner = useRef<JobRunner | null>(null)
  const { drawing } = state
  // An impossible profile has no file, and the panel says why.
  const request = useMemo(() => (checkProfile(state.saved.profile).length === 0 ? jobRequest(state, dateToday()) : null), [state])

  useEffect(() => {
    const created = createJobRunner(createPlotWorker, setReport)
    runner.current = created
    return () => {
      runner.current = null
      created.dispose()
    }
  }, [])

  useEffect(() => runner.current?.ask(request, drawing), [request, drawing])

  const retry = useCallback(() => runner.current?.retry(), [])
  const makeDryRun = useCallback(async () => {
    if (!runner.current || !request) throw new Error('There is no file to raise')
    return runner.current.makeDryRun(request, drawing)
  }, [request, drawing])

  // The first report comes only after the page is on screen.
  const isStarting = request !== null && report.status === 'idle'
  return { report: isStarting ? { ...report, status: 'working' } : report, retry, makeDryRun }
}
