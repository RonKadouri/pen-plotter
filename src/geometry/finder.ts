/** Sorts items by their place on a line, so those within a stretch are found without looking at all the others. */
export function createFinder<T>(
  items: readonly T[],
  placeOf: (item: T) => number,
): (from: number, to: number) => readonly T[] {
  const sorted = items.toSorted((a, b) => placeOf(a) - placeOf(b))
  const places = sorted.map(placeOf)

  return (from, to) => {
    let first = 0
    let end = places.length
    while (first < end) {
      const middle = (first + end) >> 1
      if (places[middle] < from) first = middle + 1
      else end = middle
    }
    while (end < places.length && places[end] <= to) end++
    return sorted.slice(first, end)
  }
}
