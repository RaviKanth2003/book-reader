// The themes a reader can pick (F-005), for the View menu: "Light", "Sepia" and "Dark".
import { Coffee, Moon, Sun, type LucideIcon } from 'lucide-react'
import type { Theme } from '../../../../shared/themes'
import { eveningActiveOf, eveningOf, shownThemeOf } from '../../stores/settings-store'
import { useSettings } from './index'

export const THEME_OPTIONS: ReadonlyArray<{ value: Theme; label: string; Icon: LucideIcon }> = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'sepia', label: 'Sepia', Icon: Coffee },
  { value: 'dark', label: 'Dark', Icon: Moon }
]

/** The shown theme, and when the evening theme returns (null unless a pick overrides it). */
export function useThemeChoice(): { theme: Theme; until: string | null } {
  const theme = useSettings(shownThemeOf)
  // F-043: after a manual pick in the evening, the tooltip says when the evening theme returns.
  const overridden = useSettings((state) => eveningActiveOf(state) && state.themeOverride !== null)
  const to = useSettings((state) => eveningOf(state.settings).to)
  return { theme, until: overridden ? to : null }
}

