import { DEFAULT_BAG, type Bag } from './bag/defaults'
import type { TeeColor } from './course/types'
import type { MemoryRound } from './memory/history'
import { sampleNewMillsHistory } from './memory/sampleHistory'
import { emptyRound, normalizeRound, type RoundState } from './round/scoring'

const BAG_KEY = 'nmgc.bag'
const ROUND_KEY = 'nmgc.round'
const SETTINGS_KEY = 'nmgc.settings'
const HISTORY_KEY = 'nmgc.history'
const DISMISS_KEY = 'nmgc.clubTruthDismissed'

export type DisplayMode = 'light' | 'outdoor' | 'dark'

export interface Settings {
  tee: TeeColor
  muted: boolean
  apiKey: string
  demoMode: boolean
  display: DisplayMode
  sampleHistory: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  tee: 'yellow',
  muted: false,
  apiKey: '',
  demoMode: true,
  display: 'light',
  sampleHistory: false,
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore quota / private-mode failures.
  }
}

export function loadBag(): Bag {
  const stored = readJson<Bag | null>(BAG_KEY, null)
  if (!stored || !Array.isArray(stored.clubs) || stored.clubs.length === 0) return structuredClone(DEFAULT_BAG)
  return stored
}

export function saveBag(bag: Bag): void {
  writeJson(BAG_KEY, bag)
}

export function loadRound(tee: TeeColor): RoundState {
  const stored = readJson<RoundState | null>(ROUND_KEY, null)
  if (!stored || !Array.isArray(stored.holes) || stored.holes.length !== 18) return emptyRound(tee)
  return normalizeRound(stored, tee)
}

export function saveRound(round: RoundState): void {
  writeJson(ROUND_KEY, round)
}

export function loadSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<Settings>>(SETTINGS_KEY, {}) }
}

export function saveSettings(settings: Settings): void {
  writeJson(SETTINGS_KEY, settings)
}

export function loadHistory(): MemoryRound[] {
  const stored = readJson<MemoryRound[] | null>(HISTORY_KEY, null)
  return Array.isArray(stored) ? stored : []
}

export function saveHistory(history: MemoryRound[]): void {
  writeJson(HISTORY_KEY, history)
}

export function loadDismissedClubTruth(): string[] {
  const stored = readJson<string[] | null>(DISMISS_KEY, null)
  return Array.isArray(stored) ? stored : []
}

export function saveDismissedClubTruth(names: string[]): void {
  writeJson(DISMISS_KEY, names)
}

export function applySampleHistory(enabled: boolean, current: MemoryRound[]): MemoryRound[] {
  const real = current.filter((round) => !round.sample)
  return enabled ? [...real, ...sampleNewMillsHistory()] : real
}
