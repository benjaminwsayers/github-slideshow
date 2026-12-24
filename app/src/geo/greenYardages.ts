import type { LatLng, PolygonFeature } from '../course/types'
import { pointInPolygon, samplePolygon, yardsBetween } from './distance'

export interface GreenYardages {
  front: number
  middle: number
  back: number
  onGreen: boolean
}

export interface GreenFrontBack {
  front: LatLng
  back: LatLng
  depthYds: number
}

export function greenYardages(player: LatLng, green: PolygonFeature): GreenYardages {
  const samples = samplePolygon(green.polygon, 1.5)
  const points = samples.length > 0 ? samples : [green.center]
  let front = Number.POSITIVE_INFINITY
  let back = 0
  for (const point of points) {
    const yards = yardsBetween(player, point)
    if (yards < front) front = yards
    if (yards > back) back = yards
  }
  const middle = yardsBetween(player, green.center)
  const onGreen = pointInPolygon(player, green.polygon)
  return {
    front: Math.round(onGreen ? 0 : front),
    middle: Math.round(middle),
    back: Math.round(back),
    onGreen,
  }
}

export function greenFrontBack(player: LatLng, green: PolygonFeature): GreenFrontBack {
  const samples = samplePolygon(green.polygon, 1.5)
  const points = samples.length > 0 ? samples : [green.center]
  let front = Number.POSITIVE_INFINITY
  let back = 0
  let frontPoint = green.center
  let backPoint = green.center
  for (const point of points) {
    const yards = yardsBetween(player, point)
    if (yards < front) {
      front = yards
      frontPoint = point
    }
    if (yards > back) {
      back = yards
      backPoint = point
    }
  }
  return {
    front: frontPoint,
    back: backPoint,
    depthYds: Math.max(1, Math.round(back - front)),
  }
}

export function positionYardsOut(
  tee: LatLng,
  greenCenter: LatLng,
  yardsOut: number,
): LatLng {
  const total = yardsBetween(tee, greenCenter)
  if (total <= 1) return greenCenter
  const remaining = Math.min(Math.max(yardsOut, 0), total)
  const t = 1 - remaining / total
  return {
    lat: tee.lat + (greenCenter.lat - tee.lat) * t,
    lng: tee.lng + (greenCenter.lng - tee.lng) * t,
  }
}
