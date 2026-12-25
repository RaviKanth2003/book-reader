// The settings panel (F-022): a modal native <dialog> with three radio groups. A choice applies
// and saves at once (the settings store); there is no Save button. While it is open it sets
// `modalOpen`, so page keys, the wheel, zoom keys and Ctrl+O do nothing. F-018 adds the
// "Windows" section (Open with) and the app version at the bottom. F-019 adds "Read text on scanned
// pages" (Automatically / Off). F-031 adds "Your data" (Back up…, Restore…) last.
import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import type { DefaultDirection } from '../../../../shared/direction'
import type { OcrSetting } from '../../../../shared/ipc'
import { isClockTime, minutesOf, type EveningTheme, type Look, type Theme } from '../../../../shared/themes'
import type { DefaultZoom } from '../../../../shared/zoom'
import { SEARCH_SITES, SEARCH_SITE_LABELS } from '../../../../shared/search-site'
import { eveningActiveOf, eveningOf, ocrSettingOf, searchSiteOf, shownThemeOf } from '../../stores/settings-store'
import { settingsStore, useSettings } from '../themes'
import { modalStore } from '../zoom'
import { DataSection } from './data-section'
import { settingsButtonRef, settingsPanelStore, useSettingsPanel } from './index'
import { WindowsSection } from './windows-section'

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
}

function RadioGroup<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  firstRadioRef,
  help,
  helpSize = 'sm'
}: RadioGroupProps<T>): React.JSX.Element {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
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
    <div className="flex items-center gap-2">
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

const LOOKS: ReadonlyArray<{ value: Look; label: string }> = [
  { value: 'classic', label: 'Classic' },
  { value: 'japanese', label: 'Japanese' },
  { value: 'margin', label: 'Margin (preview)' }
]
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

export function SettingsDialog(): React.JSX.Element {
  const open = useSettingsPanel((state) => state.open)
  const settings = useSettings((state) => state.settings)
  const readOnly = useSettings((state) => state.readOnly)
  const evening = eveningOf(settings)
  const eveningActive = useSettings(eveningActiveOf)
  const shown = useSettings(shownThemeOf)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const firstRadioRef = useRef<HTMLInputElement>(null)

  // The shared modalOpen flag follows `open`; an unmount while open must not leave it set.
  useEffect(() => {
    if (open) modalStore.getState().setModalOpen(true)
  }, [open])
  useEffect(() => () => modalStore.getState().setModalOpen(false), [])

  // Escape, the Close button and dialog.close() all end here.
  const onClose = (): void => {
    settingsPanelStore.getState().closePanel()
    modalStore.getState().setModalOpen(false)
    settingsButtonRef.current?.focus()
  }

  const {
    setTheme,
    setLook,
    setDefaultZoom,
    setDefaultDirection,
    setOcr,
    setSearchSite,
    setEveningTheme,
    setEveningFrom,
    setEveningTo
  } = settingsStore.getState()
  const sameTimes = minutesOf(evening.from) === minutesOf(evening.to)

  return (
    <Dialog
      ref={dialogRef}
      open={open}
      initialFocusRef={firstRadioRef}
      aria-labelledby="settings-title"
      onClose={onClose}
      className="w-[min(32rem,calc(100vw-2rem))]"
    >
      <h2 id="settings-title" className="m-0 mb-4 text-xl font-extrabold text-text">
        Settings
      </h2>
      {readOnly && (
        <p className="m-0 mb-4 flex items-start gap-2 rounded-md bg-accent-soft p-3 text-sm text-text">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
          {READ_ONLY_NOTE}
        </p>
      )}
      <div className="flex flex-col gap-5">
        <RadioGroup
          legend={eveningActive ? 'Theme (daytime)' : 'Theme'}
          name="settings-theme"
          value={settings.theme}
          options={THEMES}
          onChange={setTheme}
          firstRadioRef={firstRadioRef}
          help={eveningActive ? `${THEME_LABELS[shown]} is shown until ${evening.to}.` : undefined}
        />
        <div className="flex flex-col gap-2">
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
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <TimeField id="settings-evening-from" label="From" value={evening.from} onChange={setEveningFrom} />
                <TimeField id="settings-evening-to" label="To" value={evening.to} onChange={setEveningTo} />
              </div>
              {sameTimes && <p className="m-0 text-sm text-muted">Pick two different times.</p>}
            </>
          )}
        </div>
        <RadioGroup
          legend="Look"
          name="settings-look"
          value={settings.look}
          options={LOOKS}
          onChange={setLook}
          help="Japanese changes the colours and adds soft art to the Library. Pages stay as they are."
        />
        <RadioGroup
          legend="Default zoom"
          name="settings-zoom"
          value={settings.defaultZoom}
          options={ZOOMS}
          onChange={setDefaultZoom}
        />
        <RadioGroup
          legend="Default reading direction"
          name="settings-direction"
          value={settings.defaultDirection}
          options={DIRECTIONS}
          onChange={setDefaultDirection}
          help="Books that say their own direction open that way."
        />
        <RadioGroup
          legend="Read text on scanned pages"
          name="settings-ocr"
          value={ocrSettingOf(settings)}
          options={OCR_CHOICES}
          onChange={setOcr}
          help={OCR_HINT}
          helpSize="xs"
        />
        {/* F-035: the site "Search" opens. */}
        <div className="flex flex-col gap-2">
          <label htmlFor="settings-search-site" className="text-base font-extrabold text-text">
            Search site
          </label>
          <select
            id="settings-search-site"
            data-ui="field"
            value={searchSiteOf(settings)}
            onChange={(event) => {
              const site = SEARCH_SITES.find((s) => s === event.target.value)
              if (site !== undefined) setSearchSite(site)
            }}
            className="w-fit rounded-md border border-border bg-surface px-3 py-2 text-base text-text"
          >
            {SEARCH_SITES.map((site) => (
              <option key={site} value={site}>
                {SEARCH_SITE_LABELS[site]}
              </option>
            ))}
          </select>
          <p className="m-0 text-xs text-muted">Opens your web browser. Book Reader itself stays offline.</p>
        </div>
        {/* Mounted only while open, so each opening reads the registry afresh. */}
        {open && <WindowsSection />}
        {/* F-031: mounted only while open, so its result line clears when the dialog closes. */}
        {open && <DataSection />}
      </div>
      <div className="mt-6 flex items-center justify-between gap-4">
        <p className="m-0 text-xs text-muted">Book Reader {__APP_VERSION__}</p>
        <Button variant="primary" size="md" onClick={() => dialogRef.current?.close()}>
          Close
        </Button>
      </div>
    </Dialog>
  )
}
