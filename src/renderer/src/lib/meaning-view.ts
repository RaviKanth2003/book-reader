// F-036: how many senses the popup shows. Pure.
export const FIRST_SENSES = 4

/** The first 4 senses; all of them once "Show more" was pressed. `canExpand`: "Show more" is offered. */
export function visibleSenses<T>(senses: readonly T[], expanded: boolean): { shown: T[]; canExpand: boolean } {
  if (expanded || senses.length <= FIRST_SENSES) return { shown: [...senses], canExpand: false }
  return { shown: senses.slice(0, FIRST_SENSES), canExpand: true }
}
