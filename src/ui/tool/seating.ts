import type { PrinterId } from '../../core/printers'
import type { SavedProfile } from '../../core/profileFile'

/**
 * The printers whose height test showed no line or all of them, so the pen carrier is not seated right. With what
 * was known of their pen at that moment, to tell a later result from it. For this visit only.
 */
export type NotSeated = Partial<Readonly<Record<PrinterId, SavedProfile>>>

/** Keeps what was known at the first such answer. */
export const withNotSeated = (all: NotSeated, saved: SavedProfile): NotSeated => ({ ...all, [saved.profile.printer]: all[saved.profile.printer] ?? saved })

export function withSeated(all: NotSeated, printer: PrinterId): NotSeated {
  const { [printer]: _over, ...others } = all
  return others
}

const isNewResult = (next: SavedProfile, before: SavedProfile): boolean =>
  next.heightMeasuredAt !== undefined && (next.heightMeasuredAt !== before.heightMeasuredAt || next.profile.contactZ !== before.profile.contactZ)

/** A height that another tab measured counts as well. Anything else it changed says nothing about the carrier. */
export const afterNews = (all: NotSeated, profiles: Partial<Record<PrinterId, SavedProfile>>, current: SavedProfile): NotSeated =>
  Object.values(all).reduce((left, atAnswer) => {
    const { printer } = atAnswer.profile
    const next = profiles[printer]
    const before = printer === current.profile.printer ? current : atAnswer
    return next && isNewResult(next, before) ? withSeated(left, printer) : left
  }, all)
