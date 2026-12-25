// The toolbar's theme control (F-005): "Light", "Sepia" and "Dark", icon-only with a tooltip, the
// active one highlighted like the reading-direction toggle. Native buttons handle Tab, Enter and
// Space; the F-004 input map ignores Space on a focused button, so it never turns the page.
import { Coffee, Moon, Sun, type LucideIcon } from 'lucide-react'
import { Button } from '../../components/ui/button'
import type { Theme } from '../../../../shared/themes'
import { eveningActiveOf, eveningOf, shownThemeOf } from '../../stores/settings-store'
import { settingsStore, useSettings } from './index'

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

export function ThemeControl(): React.JSX.Element {
  const { theme, until } = useThemeChoice()
  return (
    <div
      role="group"
      aria-label="Theme"
      // F-013 (learner decision, spike R1): below 800 px the group leaves the toolbar (Theme stays in Settings).
      className="flex shrink-0 items-center gap-1 rounded-md border border-border p-0.5 max-[800px]:hidden"
    >
      {THEME_OPTIONS.map(({ value, label, Icon }) => {
        const active = value === theme
        return (
          <Button
            key={value}
            size="sm"
            variant={active ? 'selected' : 'ghost'}
            aria-pressed={active}
            aria-label={label}
            title={until !== null ? `${label} (until ${until})` : label}
            onClick={() => settingsStore.getState().pickTheme(value)}
            // F-010 (spike R1, learner decision): below 800 px every toolbar icon button is 32 px.
            className="max-[800px]:px-2"
          >
            <Icon aria-hidden="true" className="size-4" />
          </Button>
        )
      })}
    </div>
  )
}
