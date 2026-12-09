import { describe, expect, it } from 'vitest'
import { pageOfLabel, progressPercent } from './recent-progress'

describe('recent progress', () => {
  it('F012_AC2_progressPercentAndPageLabel', () => {
    expect(progressPercent(1, 1)).toBe(100)
    expect(progressPercent(120, 190)).toBe(63)
    expect(progressPercent(1, 2)).toBe(50)
    expect(progressPercent(1, 3)).toBe(33)
    expect(progressPercent(2, 3)).toBe(67)
    // clamped
    expect(progressPercent(300, 190)).toBe(100)
    expect(progressPercent(-4, 190)).toBe(0)
    expect(progressPercent(0, 190)).toBe(0)
    // no page count known
    expect(progressPercent(1, 0)).toBe(0)
    expect(progressPercent(5, -3)).toBe(0)

    expect(pageOfLabel(120, 190)).toBe('Page 120 of 190')
    expect(pageOfLabel(1, 1)).toBe('Page 1 of 1')
    expect(pageOfLabel(1, 2)).toBe('Page 1 of 2')
    expect(pageOfLabel(1, 0)).toBeNull()
    expect(pageOfLabel(1, -1)).toBeNull()
  })
})
