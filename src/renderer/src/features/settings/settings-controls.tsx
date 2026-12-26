// F-022's settings, one component per setting, used by the Settings screen (F-064). Each reads the
// settings store itself.
import { TriangleAlert } from 'lucide-react'
import { Input } from '../../components/ui/input'
import type { DefaultDirection } from '../../../../shared/direction'
import type { OcrSetting } from '../../../../shared/ipc'
import { isClockTime, minutesOf, type EveningTheme, type Theme } from '../../../../shared/themes'
import type { DefaultZoom } from '../../../../shared/zoom'
import { SEARCH_SITES, SEARCH_SITE_LABELS } from '../../../../shared/search-site'
import { eveningActiveOf, eveningOf, ocrSettingOf, searchSiteOf, shownThemeOf } from '../../stores/settings-store'
import { settingsStore, useSettings } from '../themes'

const READ_ONLY_NOTE =
  "settings.json was made by a newer version of Book Reader. Changes here apply until you close the app and won't be saved."

interface RadioGroupProps<T extends string> {
  legend: string
  name: string
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange(value: T): void
  firstRadioRef?: React.Ref<HTMLInputElement>
  help?: string
  /** F-019: the scanned-pages hint is --text-xs. */
  helpSize?: 'sm' | 'xs'
  /** F-064: the row's name on the Settings screen (styles.css lays it out). */
  setting?: string
}

function RadioGroup<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  firstRadioRef,
  help,
  helpSize = 'sm',
  setting
}: RadioGroupProps<T>): React.JSX.Element {
  return (
    <fieldset data-setting={setting} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-2 p-0 text-base font-extrabold text-text">{legend}</legend>
      <div data-ui="choices" className="flex flex-wrap gap-x-5 gap-y-2">
        {options.map((option, index) => (
          <label key={option.value} data-ui="choice" className="flex cursor-pointer items-center gap-2 text-base text-text">
            <input
              ref={index === 0 ? firstRadioRef : undefined}
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="size-4 cursor-pointer accent-accent"
            />
            {option.label}
          </label>
        ))}
      </div>
      {help !== undefined && (
        <p className={`m-0 ${helpSize === 'xs' ? 'text-xs' : 'text-sm'} text-muted`}>{help}</p>
      )}
    </fieldset>
  )
}

const THEMES: ReadonlyArray<{ value: Theme; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'sepia', label: 'Sepia' },
  { value: 'dark', label: 'Dark' }
]
const THEME_LABELS: Readonly<Record<Theme, string>> = { light: 'Light', sepia: 'Sepia', dark: 'Dark' }
// F-043: the "Evening theme" row.
const EVENING_CHOICES: ReadonlyArray<{ value: EveningTheme; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: 'sepia', label: 'Sepia' },
  { value: 'dark', label: 'Dark' }
]
const EVENING_HINT = "Switches by this PC's clock. Nothing is looked up online."

interface TimeFieldProps {
  id: string
  label: string
  value: string
  onChange(value: string): void
}

/** A native time field; a cleared or invalid value is ignored (the saved time stays). */
function TimeField({ id, label, value, onChange }: TimeFieldProps): React.JSX.Element {
  return (
    <div data-part="time" className="flex items-center gap-2">
      <label htmlFor={id} className="text-base text-text">
        {label}
      </label>
      <Input
        id={id}
        type="time"
        step={60}
        value={value}
        onChange={(event) => {
          if (isClockTime(event.target.value)) onChange(event.target.value)
        }}
      />
    </div>
  )
}

const ZOOMS: ReadonlyArray<{ value: DefaultZoom; label: string }> = [
  { value: 'fit-spread', label: 'Fit spread' },
  { value: 'fit-width', label: 'Fit width' }
]
// F-019: the "Scanned pages" row.
const OCR_CHOICES: ReadonlyArray<{ value: OcrSetting; label: string }> = [
  { value: 'auto', label: 'Automatically' },
  { value: 'off', label: 'Off' }
]
const OCR_HINT =
  'Uses one CPU core in the background while a book with scanned pages is open. Everything stays on this PC.'

const DIRECTIONS: ReadonlyArray<{ value: DefaultDirection; label: string }> = [
  { value: 'ltr', label: 'Left to right' },
  { value: 'rtl', label: 'Right to left' }
]

/** F-022: shown first when settings.json is read-only. */
export function ReadOnlyNote({ className }: { className?: string }): React.JSX.Element | null {
  const readOnly = useSettings((state) => state.readOnly)
  if (!readOnly) return null
  return (
    <p data-setting="note" className={className}>
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
      {READ_ONLY_NOTE}
    </p>
  )
}

export function ThemeSetting({ firstRadioRef }: { firstRadioRef?: React.Ref<HTMLInputElement> }): React.JSX.Element {
  const theme = useSettings((state) => state.settings.theme)
  const eveningTo = useSettings((state) => eveningOf(state.settings).to)
  const eveningActive = useSettings(eveningActiveOf)
  const shown = useSettings(shownThemeOf)
  return (
    <RadioGroup
      setting="theme"
      legend={eveningActive ? 'Theme (daytime)' : 'Theme'}
      name="settings-theme"
      value={theme}
      options={THEMES}
      onChange={settingsStore.getState().setTheme}
      firstRadioRef={firstRadioRef}
      help={eveningActive ? `${THEME_LABELS[shown]} is shown until ${eveningTo}.` : undefined}
    />
  )
}

export function EveningSetting(): React.JSX.Element {
  const settings = useSettings((state) => state.settings)
  const evening = eveningOf(settings)
  const { setEveningTheme, setEveningFrom, setEveningTo } = settingsStore.getState()
  const sameTimes = minutesOf(evening.from) === minutesOf(evening.to)
  return (
    <div data-setting="evening" className="flex flex-col gap-2">
      <RadioGroup
        legend="Evening theme"
        name="settings-evening"
        value={evening.theme}
        options={EVENING_CHOICES}
        onChange={setEveningTheme}
        help={EVENING_HINT}
      />
      {evening.theme !== 'off' && (
        <>
          <div data-part="times" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <TimeField id="settings-evening-from" label="From" value={evening.from} onChange={setEveningFrom} />
            <TimeField id="settings-evening-to" label="To" value={evening.to} onChange={setEveningTo} />
          </div>
          {sameTimes && <p data-part="same" className="m-0 text-sm text-muted">Pick two different times.</p>}
        </>
      )}
    </div>
  )
}

export function ZoomSetting(): React.JSX.Element {
  const zoom = useSettings((state) => state.settings.defaultZoom)
  return (
    <RadioGroup
      setting="zoom"
      legend="Default zoom"
      name="settings-zoom"
      value={zoom}
      options={ZOOMS}
      onChange={settingsStore.getState().setDefaultZoom}
    />
  )
}

export function DirectionSetting(): React.JSX.Element {
  const direction = useSettings((state) => state.settings.defaultDirection)
  return (
    <RadioGroup
      setting="direction"
      legend="Default reading direction"
      name="settings-direction"
      value={direction}
      options={DIRECTIONS}
      onChange={settingsStore.getState().setDefaultDirection}
      help="Books that say their own direction open that way."
    />
  )
}

export function OcrSettingRow(): React.JSX.Element {
  const ocr = useSettings((state) => ocrSettingOf(state.settings))
  return (
    <RadioGroup
      setting="ocr"
      legend="Read text on scanned pages"
      name="settings-ocr"
      value={ocr}
      options={OCR_CHOICES}
      onChange={settingsStore.getState().setOcr}
      help={OCR_HINT}
      helpSize="xs"
    />
  )
}

/** F-035: the site "Search" opens. */
export function SearchSiteSetting(): React.JSX.Element {
  const site = useSettings((state) => searchSiteOf(state.settings))
  return (
    <div data-setting="search" className="flex flex-col gap-2">
      <label htmlFor="settings-search-site" className="text-base font-extrabold text-text">
        Search site
      </label>
      <select
        id="settings-search-site"
        data-ui="field"
        value={site}
        onChange={(event) => {
          const next = SEARCH_SITES.find((s) => s === event.target.value)
          if (next !== undefined) settingsStore.getState().setSearchSite(next)
        }}
        className="w-fit rounded-md border border-border bg-surface px-3 py-2 text-base text-text"
      >
        {SEARCH_SITES.map((entry) => (
          <option key={entry} value={entry}>
            {SEARCH_SITE_LABELS[entry]}
          </option>
        ))}
      </select>
      <p className="m-0 text-xs text-muted">Opens your web browser. Book Reader itself stays offline.</p>
    </div>
  )
}
