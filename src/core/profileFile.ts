import { z } from 'zod'
import { PRINTER_IDS, PRINTERS, type PrinterId } from './printers'
import { defaultProfile, PROFILE_LIMITS } from './profile'
import type { Profile } from './types'

/**
 * The contact heights that files could hold before the height test. One outside today's range still loads, so that
 * the rest of the profile is not lost, and `checkProfile` then refuses to draw with it.
 */
const LOADED_CONTACT = { min: 5, max: 25 } as const
const MAX_TEMPLATE_LENGTH = 20_000

/**
 * The finest step the printer is told, in mm. A third digit would not show on the screen,
 * and could still make the safety check refuse the file. Adding 0 turns -0 into 0.
 */
const toHundredth = (value: number): number => Math.round(value * 100) / 100 + 0

const within = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max).transform(toHundredth)
const template = z.string().trim().min(1).max(MAX_TEMPLATE_LENGTH)

/** Drops what it does not know, such as the other heights that older files hold: they follow from the contact height now. */
export const profileSchema = z
  .object({
    /** Profiles from before there was a choice are all for the A1 mini. */
    printer: z.enum(PRINTER_IDS).default('a1-mini'),
    bed: z.object({ x: within(PROFILE_LIMITS.bed), y: within(PROFILE_LIMITS.bed) }),
    penOffset: z.object({ x: within(PROFILE_LIMITS.penOffset), y: within(PROFILE_LIMITS.penOffset) }),
    contactZ: within(LOADED_CONTACT),
    leanDeg: within(PROFILE_LIMITS.leanDeg),
    lineWidth: within(PROFILE_LIMITS.lineWidth),
    drawSpeed: within(PROFILE_LIMITS.drawSpeed),
    travelSpeed: within(PROFILE_LIMITS.travelSpeed),
    startTemplate: template,
    endTemplate: template,
  })
  .refine((p) => p.bed.x <= PRINTERS[p.printer].bed.x, { path: ['bed', 'x'], message: 'bed-too-large' })
  .refine((p) => p.bed.y <= PRINTERS[p.printer].bed.y, { path: ['bed', 'y'], message: 'bed-too-large' })

const usableSchema = profileSchema.refine(({ contactZ }) => contactZ >= PROFILE_LIMITS.contactZ.min && contactZ <= PROFILE_LIMITS.contactZ.max, {
  path: ['contactZ'],
  message: 'contact-out-of-range',
})

/** The end of the file as it was before it followed the bed: 10 mm from the end of the printer's own, whatever the profile said. */
const oldEndTemplate = (printer: PrinterId): string => `G1 Z40 F600      ; lift
G1 Y${PRINTERS[printer].bed.y - 10} F6000    ; bring the bed forward
M400             ; wait for moves to finish
M104 S0
M140 S0
M106 P1 S0`

/** Only an end that nobody touched is brought up to date. An edited one is the person's own. */
const upToDate = (profile: Profile): Profile =>
  profile.endTemplate === oldEndTemplate(profile.printer) ? { ...profile, endTemplate: defaultProfile(profile.printer).endTemplate } : profile

const PROFILE_FILE_VERSION = 1
const MAX_DATE_LENGTH = 40

const profileFileSchema = z.object({
  app: z.literal('pen-plotter'),
  version: z.literal(PROFILE_FILE_VERSION),
  /** Date the offsets were measured on a printer, or null while they are still the model's values. */
  measuredAt: z.string().max(MAX_DATE_LENGTH).nullable(),
  /** The same for the contact height and the height test. Left out while it is still the model's value. */
  heightMeasuredAt: z.string().max(MAX_DATE_LENGTH).exactOptional(),
  profile: profileSchema,
})

export interface SavedProfile {
  /** When the pen's offsets were measured. */
  readonly measuredAt: string | null
  /** When the contact height was. Left out until then. */
  readonly heightMeasuredAt?: string
  readonly profile: Profile
}

export interface ProfileIssue {
  /** Dotted path to the field, such as `penOffset.y`. Empty when the file itself is unreadable. */
  readonly field: string
  readonly code: string
}

export type ProfileResult =
  | { readonly ok: true; readonly saved: SavedProfile }
  | { readonly ok: false; readonly issues: readonly ProfileIssue[] }

const toIssues = (error: z.ZodError): readonly ProfileIssue[] =>
  error.issues.map((issue) => ({
    field: issue.path.filter((part) => part !== 'profile').join('.'),
    code: issue.code === 'custom' ? issue.message : issue.code,
  }))

/**
 * The same pen with another contact height. The pen leans, so offsets that were measured at the old height are a
 * little off at the new one, and no longer count as measured.
 */
export function withContactHeight({ profile, measuredAt }: SavedProfile, contactZ: number, heightMeasuredAt?: string): SavedProfile {
  const isSame = contactZ === profile.contactZ
  return { measuredAt: isSame ? measuredAt : null, ...(heightMeasuredAt === undefined ? {} : { heightMeasuredAt }), profile: { ...profile, contactZ } }
}

/** What keeps a profile from being drawn with. */
export function checkProfile(profile: Profile): readonly ProfileIssue[] {
  const result = usableSchema.safeParse(profile)
  return result.success ? [] : toIssues(result.error)
}

export function serializeProfile(saved: SavedProfile): string {
  const file = { app: 'pen-plotter', version: PROFILE_FILE_VERSION, ...saved }
  return `${JSON.stringify(file, null, 2)}\n`
}

export function parseProfile(text: string): ProfileResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, issues: [{ field: '', code: 'not-json' }] }
  }
  const result = profileFileSchema.safeParse(data)
  if (!result.success) return { ok: false, issues: toIssues(result.error) }
  const { app: _app, version: _version, ...saved } = result.data
  return { ok: true, saved: { ...saved, profile: upToDate(saved.profile) } }
}
