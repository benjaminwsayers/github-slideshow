export interface WindObservation {
  speedMph: number
  /** Meteorological direction the wind is coming FROM, degrees. */
  fromDeg: number
  source: 'live' | 'cache' | 'manual' | 'fallback'
  fetchedAt?: number
}

export interface RelativeWind {
  headwindMph: number
  crosswindMph: number
  /** Positive crosswind is left-to-right. */
  crossLabel: 'L→R' | 'R→L' | 'none'
  headLabel: 'into' | 'down' | 'none'
  summary: string
}

export interface PlaysLikeResult {
  shotBearingDeg: number
  rawYards: number
  playsLikeYards: number
  deltaYards: number
  wind: RelativeWind
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360
}

export function relativeWind(wind: WindObservation, shotBearingDeg: number): RelativeWind {
  const rel = normalizeDeg(wind.fromDeg - shotBearingDeg)
  const rad = (rel * Math.PI) / 180
  const headwindMph = wind.speedMph * Math.cos(rad)
  // rel=90 means wind from the right, blowing left: R→L, negative L→R.
  const crossFromRightMph = wind.speedMph * Math.sin(rad)
  const crosswindMph = -crossFromRightMph
  const headLabel = headwindMph > 1.5 ? 'into' : headwindMph < -1.5 ? 'down' : 'none'
  const crossLabel = crosswindMph > 1.5 ? 'L→R' : crosswindMph < -1.5 ? 'R→L' : 'none'

  const bits: string[] = wind.source === 'fallback' ? ['Wind unavailable'] : [`${Math.round(wind.speedMph)} mph`]
  if (wind.source !== 'fallback') {
    if (headLabel === 'into') bits.push('into')
    if (headLabel === 'down') bits.push('downwind')
    if (crossLabel !== 'none') bits.push(`hurting ${crossLabel}`)
    if (headLabel === 'none' && crossLabel === 'none') bits.push('calm')
  }

  return {
    headwindMph,
    crosswindMph,
    crossLabel,
    headLabel,
    summary: bits.join(' '),
  }
}

/**
 * Headwind adds ~0.5% of distance per mph; tailwind helps a little less.
 * 10 mph into a 150-yard shot ≈ +8 yards.
 */
export function windYardageDelta(rawYards: number, headwindMph: number): number {
  const factor = headwindMph >= 0 ? 0.005 : 0.0035
  return rawYards * factor * headwindMph
}

export function playsLike(
  rawYards: number,
  shotBearingDeg: number,
  wind: WindObservation,
  extras?: { uphill?: boolean; downhill?: boolean; lieAdjustYards?: number },
): PlaysLikeResult {
  const windRel = relativeWind(wind, shotBearingDeg)
  let adjusted = rawYards + windYardageDelta(rawYards, windRel.headwindMph)
  if (extras?.uphill) adjusted += Math.max(4, rawYards * 0.06)
  if (extras?.downhill) adjusted -= Math.max(3, rawYards * 0.04)
  if (extras?.lieAdjustYards) adjusted += extras.lieAdjustYards
  const playsLikeYards = Math.max(1, Math.round(adjusted))
  return {
    shotBearingDeg,
    rawYards: Math.round(rawYards),
    playsLikeYards,
    deltaYards: playsLikeYards - Math.round(rawYards),
    wind: windRel,
  }
}

export function windArrowRotation(fromDeg: number): number {
  // Arrow points where the wind is blowing TO.
  return normalizeDeg(fromDeg + 180)
}
