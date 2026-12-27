import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../../../core/profile'
import type { Toolpath, Violation } from '../../../core/types'
import type { JobOutput } from '../../../pipeline'
import type { JobReport, JobRequest } from '../jobRunner'
import { verdictOn } from './verdict'

const path = (strokes: number): Toolpath => ({
  count: 0,
  kinds: new Uint8Array(),
  coords: new Float32Array(),
  lines: new Uint32Array(),
  endTimes: new Float32Array(),
  stats: { strokes, lifts: strokes, drawLength: 0, travelLength: 0, seconds: 0 },
})
const heating: Violation = { rule: 3, line: 4, message: '', code: 'heating', values: {} }
const request: JobRequest = {
  kind: 'calibration',
  paper: { width: 105, height: 148, originX: 0, originY: 0 },
  profile: DEFAULT_PROFILE,
  placement: { scale: 1, rotationDeg: 0, centerX: 0, centerY: 0 },
  dryRun: false,
  date: '',
}

const output = (change: Partial<JobOutput> = {}): JobOutput => ({ gcode: 'G21', toolpath: path(5), violations: [], clipped: 0, dropped: 0, ...change })
const report = (status: JobReport['status'], change?: Partial<JobOutput>): JobReport => ({
  status,
  result: change === undefined ? null : { request, output: output(change) },
  error: null,
})

describe('verdictOn', () => {
  test('waits for a drawing', () => {
    expect(verdictOn(report('idle'), null)).toEqual({ kind: 'idle' })
  })

  test('lets a checked file be saved, and says how many lines were cut or left out', () => {
    expect(verdictOn(report('ready', { clipped: 2, dropped: 3 }), null)).toEqual({ kind: 'passed', clipped: 2, dropped: 3 })
  })

  test('has nothing to save when the file draws nothing', () => {
    expect(verdictOn(report('ready', { toolpath: path(0), clipped: 7 }), null)).toEqual({ kind: 'empty' })
  })

  test('tells a drawing of which every line is too short from an empty one', () => {
    expect(verdictOn(report('ready', { toolpath: path(0), dropped: 7 }), null)).toEqual({ kind: 'specks' })
  })

  test('says when the height test has no room, and not that there is nothing to draw', () => {
    expect(verdictOn(report('ready', { toolpath: path(0), hasNoRoom: true }), null)).toEqual({ kind: 'noRoom' })
  })

  test('blocks a file that breaks a rule, even one that draws nothing', () => {
    expect(verdictOn(report('ready', { toolpath: path(0), violations: [heating] }), null)).toEqual({ kind: 'blocked', violations: [heating], gcode: 'G21' })
  })

  test('never offers the file of older settings', () => {
    expect(verdictOn(report('working', {}), null)).toEqual({ kind: 'working' })
    expect(verdictOn(report('failed', {}), null)).toEqual({ kind: 'failed' })
  })

  test('says first that the profile is impossible', () => {
    expect(verdictOn(report('ready', {}), 'The heights do not work.')).toEqual({ kind: 'profile', problem: 'The heights do not work.' })
  })
})
