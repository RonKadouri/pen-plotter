import type { ToolState } from './state'
import type { TabStore } from './tabStore'

interface LeftWork {
  readonly state: ToolState
  /** Goes with it: it knows what another tab has changed by the time somebody comes back. */
  readonly store: TabStore
}

let left: LeftWork | null = null

/** What was on the table when the tool was last open. Kept for this visit only, and nowhere but in memory. */
export const leftWork = (): LeftWork | null => left

export const leaveWork = (work: LeftWork | null): void => {
  left = work
}
