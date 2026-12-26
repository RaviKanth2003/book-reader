// F-064: Settings as a screen of its own in the Margin look, laid over the reading row (the book,
// the Library or the Notebook stays mounted, invisible, behind it). The controls are the dialog's.
// While it is mounted it holds `modalOpen`, as the dialog does, so the book's keys and the wheel
// do nothing.
import { useEffect, useRef } from 'react'
import { modalStore } from '../zoom'
import { DataSection } from './data-section'
import {
  DirectionSetting,
  EveningSetting,
  OcrSettingRow,
  ReadOnlyNote,
  SearchSiteSetting,
  ThemeSetting,
  ZoomSetting
} from './settings-controls'
import { WindowsSection } from './windows-section'

function Block({ name, children }: { name: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <section data-settings-block="">
      <h2>{name}</h2>
      <div data-settings-rows="">{children}</div>
    </section>
  )
}

export function SettingsScreen(): React.JSX.Element {
  const firstRadioRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    modalStore.getState().setModalOpen(true)
    firstRadioRef.current?.focus()
    return () => modalStore.getState().setModalOpen(false)
  }, [])

  return (
    <section data-settings-screen="" aria-labelledby="settings-title">
      <div data-settings-column="">
        <h1 id="settings-title">Settings</h1>
        <ReadOnlyNote />
        <Block name="Reading">
          <ThemeSetting firstRadioRef={firstRadioRef} />
          <EveningSetting />
          <ZoomSetting />
          <DirectionSetting />
        </Block>
        <Block name="Scanned pages">
          <OcrSettingRow />
        </Block>
        <Block name="Look up">
          <SearchSiteSetting />
        </Block>
        <DataSection />
        <WindowsSection />
        <p data-settings-version="">Book Reader {__APP_VERSION__}</p>
      </div>
    </section>
  )
}
