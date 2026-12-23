import type { LatLng } from '../course/types'
import type { WindObservation } from './playsLike'

const CACHE_KEY = 'nmgc.windCache'
const CACHE_MS = 15 * 60 * 1000

interface WindCache {
  lat: number
  lng: number
  speedMph: number
  fromDeg: number
  fetchedAt: number
}

function readCache(): WindCache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as WindCache
  } catch {
    return null
  }
}

function writeCache(cache: WindCache): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    // Ignore quota / private-mode failures.
  }
}

export function cachedWind(now = Date.now()): WindObservation | null {
  const cache = readCache()
  if (!cache) return null
  if (now - cache.fetchedAt > CACHE_MS * 4) return null
  return {
    speedMph: cache.speedMph,
    fromDeg: cache.fromDeg,
    source: 'cache',
    fetchedAt: cache.fetchedAt,
  }
}

let inflight: Promise<WindObservation> | null = null

export async function fetchLiveWind(at: LatLng): Promise<WindObservation> {
  if (inflight) return inflight
  inflight = fetchLiveWindOnce(at).finally(() => {
    inflight = null
  })
  return inflight
}

async function fetchLiveWindOnce(at: LatLng): Promise<WindObservation> {
  const cache = readCache()
  const now = Date.now()
  if (cache && now - cache.fetchedAt <= CACHE_MS) {
    return {
      speedMph: cache.speedMph,
      fromDeg: cache.fromDeg,
      source: 'cache',
      fetchedAt: cache.fetchedAt,
    }
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${at.lat}` +
    `&longitude=${at.lng}&current=wind_speed_10m,wind_direction_10m` +
    `&wind_speed_unit=mph&timezone=Europe%2FLondon`

  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Open-Meteo ${response.status}`)
    const data = (await response.json()) as {
      current?: { wind_speed_10m?: number; wind_direction_10m?: number }
    }
    const speed = data.current?.wind_speed_10m
    const from = data.current?.wind_direction_10m
    if (typeof speed !== 'number' || typeof from !== 'number') {
      throw new Error('Open-Meteo missing wind fields')
    }
    const observation: WindObservation = {
      speedMph: speed,
      fromDeg: from,
      source: 'live',
      fetchedAt: now,
    }
    writeCache({ lat: at.lat, lng: at.lng, speedMph: speed, fromDeg: from, fetchedAt: now })
    return observation
  } catch {
    const stale = cachedWind(now)
    if (stale) return stale
    return { speedMph: 0, fromDeg: 0, source: 'fallback', fetchedAt: now }
  }
}
