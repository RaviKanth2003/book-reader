// The toolbar's theme control (F-005): "Light", "Sepia" and "Dark", icon-only with a tooltip, the
// active one highlighted like the reading-direction toggle. Native buttons handle Tab, Enter and
// Space; the F-004 input map ignores Space on a focused button, so it never turns the page.
import { Coffee, Moon, Sun, type LucideIcon } from 'lucide-react'
import { Button } from '../../components/ui/button'
import type { Theme } from '../../../../shared/themes'
import { settingsStore, useSettings } from './index'

const OPTIONS: ReadonlyArray<{ value: Theme; label: string; Icon: LucideIcon }> = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'sepia', label: 'Sepia', Icon: Coffee },
  { value: 'dark', label: 'Dark', Icon: Moon }
]

export function ThemeControl(): React.JSX.Element {
  const theme = useSettings((state) => state.settings.theme)
  return (
    <div
      role="group"
      aria-label="Theme"
      // F-013 (learner decision, spike R1): below 800 px the group leaves the toolbar (Theme stays in Settings).
      className="flex shrink-0 items-center gap-1 rounded-md border border-border p-0.5 max-[800px]:hidden"
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = value === theme
        return (
          <Button
            key={value}
            size="sm"
            variant={active ? 'selected' : 'ghost'}
            aria-pressed={active}
            aria-label={label}
            title={label}
            onClick={() => settingsStore.getState().setTheme(value)}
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
