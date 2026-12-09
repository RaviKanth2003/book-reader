// F-032's one memory measurement rule (spec "Memory measurement rule", decision B).

/** MB above a criterion's limit that ONE sample may use (reported; Gate 2 fails if both runs use it). */
export const MEMORY_ALLOWANCE_MB = 20

export interface MemoryVerdict {
  /** The highest sample. */
  max: number
  /** The sample that used the allowance (limit <= it < limit + 20), or null. */
  allowance: number | null
  pass: boolean
  reason: string
}

/**
 * Every sample is below `limit`; one sample in [limit, limit + 20) is allowed and reported; a
 * sample at or above limit + 20, or two samples at or above the limit, fail.
 */
export function memoryRuleVerdict(samples: number[], limit: number): MemoryVerdict {
  if (samples.length === 0) return { max: 0, allowance: null, pass: false, reason: 'no samples' }
  const max = Math.max(...samples)
  const over = samples.filter((mb) => mb >= limit)
  if (over.length === 0) return { max, allowance: null, pass: true, reason: `all ${samples.length} samples below ${limit} MB` }
  if (max >= limit + MEMORY_ALLOWANCE_MB) {
    return { max, allowance: null, pass: false, reason: `a sample of ${max.toFixed(1)} MB is at or above ${limit + MEMORY_ALLOWANCE_MB} MB` }
  }
  if (over.length > 1) {
    return { max, allowance: null, pass: false, reason: `${over.length} samples are at or above ${limit} MB (one is allowed)` }
  }
  return { max, allowance: over[0], pass: true, reason: `one sample (${over[0].toFixed(1)} MB) used the allowance above ${limit} MB` }
}

/** The median of `samples[from..to]` (both included): the level of a stretch of samples. */
export function level(samples: number[], from: number, to: number): number {
  const part = samples.slice(from, to + 1).sort((a, b) => a - b)
  if (part.length === 0) throw new RangeError(`no samples between ${from} and ${to}`)
  const mid = Math.floor(part.length / 2)
  return part.length % 2 === 1 ? part[mid] : (part[mid - 1] + part[mid]) / 2
}
