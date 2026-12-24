import type { CourseData, LatLng, TeeColor } from '../course/types'
import { positionYardsOut } from '../geo/greenYardages'
import type { DisplayMode, Settings } from '../storage'
import type { WindObservation } from '../wind/playsLike'

function displayLabel(mode: DisplayMode): string {
  switch (mode) {
    case 'light':
      return 'Light'
    case 'outdoor':
      return 'Outdoor'
    case 'dark':
      return 'Dark'
    default: {
      const exhaustive: never = mode
      return exhaustive
    }
  }
}

function teeLabel(tee: TeeColor): string {
  switch (tee) {
    case 'white':
      return 'White'
    case 'yellow':
      return 'Yellow'
    case 'red':
      return 'Red'
    default: {
      const exhaustive: never = tee
      return exhaustive
    }
  }
}

interface SettingsSheetProps {
  course: CourseData
  holeNumber: number
  settings: Settings
  wind: WindObservation
  embedded?: boolean
  onChange: (settings: Settings) => void
  onTee: (tee: TeeColor) => void
  onDemoMode: (on: boolean) => void
  onPlayer: (point: LatLng) => void
  onWindManual: (wind: WindObservation) => void
  onClose: () => void
  onOpenMapper?: () => void
}

export function SettingsSheet({
  course,
  holeNumber,
  settings,
  wind,
  onChange,
  onTee,
  onDemoMode,
  onPlayer,
  onWindManual,
  onClose,
  onOpenMapper,
  embedded = false,
}: SettingsSheetProps) {
  const hole = course.holes[holeNumber - 1]
  const form = (
      <form
        className={embedded ? 'panel setup-panel' : 'sheet'}
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="sheet-head">
          <h2>Setup</h2>
          {!embedded && (
            <button type="button" className="pill" onClick={onClose}>
              Close
            </button>
          )}
        </div>

        <div>
          <p className="eyebrow">Display</p>
          <div className="mode-row">
            {(['light', 'outdoor', 'dark'] as DisplayMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={settings.display === mode ? 'on' : ''}
                onClick={() => onChange({ ...settings, display: mode })}
              >
                {displayLabel(mode)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="eyebrow">Tee</p>
          <div className="tee-row">
            {(['white', 'yellow', 'red'] as TeeColor[]).map((tee) => (
              <button
                key={tee}
                type="button"
                className={settings.tee === tee ? 'on' : ''}
                onClick={() => onTee(tee)}
              >
                {teeLabel(tee)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="eyebrow">Position</p>
          <div className="demo-row">
            <button type="button" className={!settings.demoMode ? 'on' : ''} onClick={() => onDemoMode(false)}>
              Live GPS
            </button>
            <button type="button" className={settings.demoMode ? 'on' : ''} onClick={() => onDemoMode(true)}>
              Demo
            </button>
          </div>
          {settings.demoMode && (
            <div className="demo-row" style={{ marginTop: 8 }}>
              <button type="button" onClick={() => onPlayer(hole.tee.position)}>
                Tee
              </button>
              <button
                type="button"
                onClick={() => onPlayer(positionYardsOut(hole.tee.position, hole.green.center, 150))}
              >
                150 out
              </button>
            </div>
          )}
        </div>

        <label className="field">
          <span>Wind mph</span>
          <input
            type="number"
            min={0}
            max={40}
            value={Math.round(wind.speedMph)}
            onChange={(event) =>
              onWindManual({ ...wind, speedMph: Number(event.target.value) || 0, source: 'manual' })
            }
          />
        </label>
        <label className="field">
          <span>Wind from °</span>
          <input
            type="number"
            min={0}
            max={359}
            value={Math.round(wind.fromDeg)}
            onChange={(event) =>
              onWindManual({ ...wind, fromDeg: Number(event.target.value) || 0, source: 'manual' })
            }
          />
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={settings.muted}
            onChange={(event) => onChange({ ...settings, muted: event.target.checked })}
          />
          Mute spoken replies
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.sampleHistory}
            onChange={(event) => onChange({ ...settings, sampleHistory: event.target.checked })}
          />
          Load sample New Mills history
        </label>
        <label className="field">
          <span>Optional OpenAI / Anthropic key</span>
          <input
            type="password"
            autoComplete="off"
            placeholder="Stored only on this phone"
            value={settings.apiKey}
            onChange={(event) => onChange({ ...settings, apiKey: event.target.value })}
          />
        </label>
        {onOpenMapper && (
          <button type="button" className="mapper-entry" onClick={onOpenMapper}>
            Course Mapper
          </button>
        )}
        <p className="fine-print">{course.attribution}</p>
      </form>
  )

  if (embedded) return form

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      {form}
    </div>
  )
}
