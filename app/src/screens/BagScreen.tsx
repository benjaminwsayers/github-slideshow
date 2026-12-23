import { useState } from 'react'
import { MISS_OPTIONS, type Bag, type MissPattern } from '../bag/defaults'
import type { ClubTruth } from '../memory/clubTruth'
import { clubTruthLine } from '../memory/clubTruth'

function missLabel(miss: MissPattern): string {
  switch (miss) {
    case 'straight':
      return 'Straight'
    case 'pull':
      return 'Pull'
    case 'push':
      return 'Push'
    case 'fade':
      return 'Fade'
    case 'draw':
      return 'Draw'
    case 'slice':
      return 'Slice'
    case 'hook':
      return 'Hook'
    default: {
      const exhaustive: never = miss
      return exhaustive
    }
  }
}

interface BagScreenProps {
  bag: Bag
  truth: ClubTruth | null
  onChange: (bag: Bag) => void
  onUpdateTruth: () => void
  onDismissTruth: () => void
}

export function BagScreen({ bag, truth, onChange, onUpdateTruth, onDismissTruth }: BagScreenProps) {
  const [editId, setEditId] = useState<string | null>(null)
  const editing = bag.clubs.find((club) => club.id === editId) ?? null
  const usualMiss = bag.clubs.find((club) => club.id === 'driver')?.miss ?? 'straight'

  function updateClub(id: string, patch: Partial<Bag['clubs'][number]>) {
    onChange({
      ...bag,
      clubs: bag.clubs.map((club) => (club.id === id ? { ...club, ...patch } : club)),
    })
  }

  return (
    <section className="panel">
      <h1>Bag</h1>
      {truth && (
        <div className="truth-banner">
          <p>{clubTruthLine(truth)}</p>
          <div className="truth-actions">
            <button type="button" className="pill primary" onClick={onUpdateTruth}>
              Update
            </button>
            <button type="button" className="pill" onClick={onDismissTruth}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      <label className="handicap-row">
        <span>Handicap</span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          max={54}
          step={0.1}
          value={bag.handicap}
          onChange={(event) => onChange({ ...bag, handicap: Number(event.target.value) || 0 })}
        />
      </label>
      <div className="miss-row ruled-row">
        <span>Usual miss</span>
        <span className="miss">{missLabel(usualMiss)}</span>
      </div>
      <ul className="bag-list">
        {bag.clubs.map((club) => (
          <li key={club.id}>
            <button type="button" className="bag-row" onClick={() => setEditId(club.id)}>
              <strong>{club.name}</strong>
              <span className="carry">{club.id === 'putter' ? '—' : club.carryYds}</span>
              <span className="miss">{club.id === 'putter' ? '' : missLabel(club.miss)}</span>
            </button>
          </li>
        ))}
      </ul>
      {editing && (
        <div className="sheet-backdrop" onClick={() => setEditId(null)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-head">
              <h2>{editing.name}</h2>
              <button type="button" className="pill" onClick={() => setEditId(null)}>
                Done
              </button>
            </div>
            {editing.id !== 'putter' && (
              <div className="stepper">
                <button
                  type="button"
                  aria-label="Decrease carry"
                  onClick={() => updateClub(editing.id, { carryYds: Math.max(0, editing.carryYds - 1) })}
                >
                  −
                </button>
                <strong>{editing.carryYds}</strong>
                <button
                  type="button"
                  aria-label="Increase carry"
                  onClick={() => updateClub(editing.id, { carryYds: Math.min(350, editing.carryYds + 1) })}
                >
                  +
                </button>
              </div>
            )}
            {editing.id !== 'putter' && (
              <label className="field">
                <span>Miss</span>
                <select
                  value={editing.miss}
                  onChange={(event) => updateClub(editing.id, { miss: event.target.value as MissPattern })}
                >
                  {MISS_OPTIONS.map((miss) => (
                    <option key={miss} value={miss}>
                      {missLabel(miss)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
