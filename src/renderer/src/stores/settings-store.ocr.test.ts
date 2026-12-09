import { describe, expect, it } from 'vitest'
import type { Settings } from '../../../shared/ipc'
import { ocrSettingOf } from './settings-store'

describe('ocr setting default', () => {
  // F-020 renamed F019_AC2_ocrIsOffUntilChosen: the default is Automatically again, a stored Off is kept.
  it('F020_ocrSettingFallbackIsAuto', () => {
    expect(ocrSettingOf({} as Settings)).toBe('auto')
    expect(ocrSettingOf({ ocr: 'off' } as Settings)).toBe('off')
    expect(ocrSettingOf({ ocr: 'auto' } as Settings)).toBe('auto')
    // anything else falls back to the default
    expect(ocrSettingOf({ ocr: 'banana' } as unknown as Settings)).toBe('auto')
  })
})
