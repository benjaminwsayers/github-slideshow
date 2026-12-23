import type { LatLng } from '../course/types'

const EARTH_RADIUS_M = 6371000
export const METERS_TO_YARDS = 1.0936133

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI
}

export function metersBetween(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const dLat = lat2 - lat1
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function yardsBetween(a: LatLng, b: LatLng): number {
  return metersBetween(a, b) * METERS_TO_YARDS
}

export function bearingDegrees(from: LatLng, to: LatLng): number {
  const lat1 = toRad(from.lat)
  const lat2 = toRad(to.lat)
  const dLng = toRad(to.lng - from.lng)
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  return (toDeg(Math.atan2(y, x)) + 360) % 360
}

export function destinationPoint(from: LatLng, bearingDeg: number, yards: number): LatLng {
  const distM = yards / METERS_TO_YARDS
  const brng = toRad(bearingDeg)
  const lat1 = toRad(from.lat)
  const lng1 = toRad(from.lng)
  const ang = distM / EARTH_RADIUS_M
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(brng),
  )
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(ang) * Math.cos(lat1),
      Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2),
    )
  return { lat: toDeg(lat2), lng: ((toDeg(lng2) + 540) % 360) - 180 }
}

export function interpolate(a: LatLng, b: LatLng, t: number): LatLng {
  return {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
  }
}

export function pointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i]
    const pj = polygon[j]
    const intersect =
      pi.lng > point.lng !== pj.lng > point.lng &&
      point.lat < ((pj.lat - pi.lat) * (point.lng - pi.lng)) / (pj.lng - pi.lng + Number.EPSILON) + pi.lat
    if (intersect) inside = !inside
  }
  return inside
}

export function samplePolygon(polygon: LatLng[], stepYards = 2): LatLng[] {
  if (polygon.length === 0) return []
  const samples: LatLng[] = []
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    samples.push(a)
    const edge = yardsBetween(a, b)
    const steps = Math.max(1, Math.ceil(edge / stepYards))
    for (let s = 1; s < steps; s++) {
      samples.push(interpolate(a, b, s / steps))
    }
  }
  return samples
}

export function closestPointOnSegment(point: LatLng, a: LatLng, b: LatLng): LatLng {
  const ax = a.lng
  const ay = a.lat
  const bx = b.lng
  const by = b.lat
  const px = point.lng
  const py = point.lat
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return a
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return { lat: ay + t * dy, lng: ax + t * dx }
}

export function distanceToPolylineYards(point: LatLng, line: LatLng[]): number {
  if (line.length === 0) return Number.POSITIVE_INFINITY
  if (line.length === 1) return yardsBetween(point, line[0])
  let best = Number.POSITIVE_INFINITY
  for (let i = 0; i < line.length - 1; i++) {
    const closest = closestPointOnSegment(point, line[i], line[i + 1])
    best = Math.min(best, yardsBetween(point, closest))
  }
  return best
}

export function distanceToPolygonYards(point: LatLng, polygon: LatLng[]): number {
  if (polygon.length === 0) return Number.POSITIVE_INFINITY
  if (pointInPolygon(point, polygon)) return 0
  let best = Number.POSITIVE_INFINITY
  for (let i = 0; i < polygon.length; i++) {
    const closest = closestPointOnSegment(point, polygon[i], polygon[(i + 1) % polygon.length])
    best = Math.min(best, yardsBetween(point, closest))
  }
  return best
}

/** Local east/north metres relative to an origin. */
export function toLocalMeters(point: LatLng, origin: LatLng): { east: number; north: number } {
  const north = (point.lat - origin.lat) * 111320
  const east = (point.lng - origin.lng) * 111320 * Math.cos(toRad(origin.lat))
  return { east, north }
}

export function fromLocalMeters(east: number, north: number, origin: LatLng): LatLng {
  return {
    lat: origin.lat + north / 111320,
    lng: origin.lng + east / (111320 * Math.cos(toRad(origin.lat))),
  }
}

export function crossTrackYards(point: LatLng, start: LatLng, end: LatLng): number {
  const p = toLocalMeters(point, start)
  const e = toLocalMeters(end, start)
  const len = Math.hypot(e.east, e.north)
  if (len === 0) return Math.hypot(p.east, p.north) * METERS_TO_YARDS
  const cross = (e.east * p.north - e.north * p.east) / len
  return cross * METERS_TO_YARDS
}

export function alongTrackYards(point: LatLng, start: LatLng, end: LatLng): number {
  const p = toLocalMeters(point, start)
  const e = toLocalMeters(end, start)
  const len = Math.hypot(e.east, e.north)
  if (len === 0) return 0
  const along = (p.east * e.east + p.north * e.north) / len
  return along * METERS_TO_YARDS
}
