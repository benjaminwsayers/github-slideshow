import type { CourseData, HoleData, LatLng } from '../course/types'
import { bearingDegrees, fromLocalMeters, toLocalMeters, yardsBetween } from './distance'
import { nearbyFairways, nearbyWater } from './hazards'
import {
  TILE_SIZE,
  lngLatToWorld,
  metersPerPixel,
  wrapTileX,
  type MapTile,
} from './mercator'

export interface ViewPadding {
  top: number
  right: number
  bottom: number
  left: number
}

export interface HoleView {
  width: number
  height: number
  origin: LatLng
  bearingDeg: number
  metersPerPx: number
  zoom: number
  scale: number
  centerX: number
  centerY: number
  cover: number
}

export type HoleFraming = 'hole' | 'overview' | 'player'

export const CADDIE_VIEW_PADDING: ViewPadding = {
  top: 92,
  right: 64,
  bottom: 236,
  left: 22,
}

export function paddingForFraming(framing: HoleFraming): ViewPadding {
  switch (framing) {
    case 'hole':
      return CADDIE_VIEW_PADDING
    case 'overview':
      return { top: 108, right: 72, bottom: 252, left: 36 }
    case 'player':
      return { top: 100, right: 64, bottom: 240, left: 28 }
    default: {
      const exhaustive: never = framing
      return exhaustive
    }
  }
}

function rotateToHole(
  east: number,
  north: number,
  bearingDeg: number,
): { right: number; forward: number } {
  const rad = (bearingDeg * Math.PI) / 180
  const sin = Math.sin(rad)
  const cos = Math.cos(rad)
  return {
    right: east * cos - north * sin,
    forward: east * sin + north * cos,
  }
}

function rotateFromHole(
  right: number,
  forward: number,
  bearingDeg: number,
): { east: number; north: number } {
  const rad = (bearingDeg * Math.PI) / 180
  const sin = Math.sin(rad)
  const cos = Math.cos(rad)
  return {
    east: right * cos + forward * sin,
    north: -right * sin + forward * cos,
  }
}

export function collectHoleViewPoints(
  course: CourseData,
  hole: HoleData,
  player: LatLng,
): LatLng[] {
  const points: LatLng[] = [hole.tee.position, hole.green.center, player, ...hole.green.polygon]
  for (const bunker of hole.nearbyBunkers) points.push(...bunker.polygon)
  for (const fairway of nearbyFairways(course, hole)) points.push(fairway.center)
  for (const water of nearbyWater(course, hole)) points.push(...water.polygon)
  return points
}

function chooseZoom(lat: number, idealMpp: number): { zoom: number; scale: number; metersPerPx: number } {
  let zoom = 16
  let best = Number.POSITIVE_INFINITY
  for (let candidate = 15; candidate <= 19; candidate += 1) {
    const native = metersPerPixel(lat, candidate)
    const scale = native / idealMpp
    const penalty = scale > 1.08 ? (scale - 1) * 4 : Math.abs(1 - scale)
    if (penalty < best) {
      best = penalty
      zoom = candidate
    }
  }
  const native = metersPerPixel(lat, zoom)
  return { zoom, scale: native / idealMpp, metersPerPx: idealMpp }
}

export function buildHoleView(
  course: CourseData,
  hole: HoleData,
  player: LatLng,
  width: number,
  height: number,
  padding?: ViewPadding,
  framing: HoleFraming = 'hole',
): HoleView {
  const usedPadding = padding ?? paddingForFraming(framing)
  const origin =
    framing === 'player'
      ? player
      : {
          lat: (hole.tee.position.lat + hole.green.center.lat) / 2,
          lng: (hole.tee.position.lng + hole.green.center.lng) / 2,
        }
  const bearingDeg = bearingDegrees(hole.tee.position, hole.green.center)
  const usableW = Math.max(120, width - usedPadding.left - usedPadding.right)
  const usableH = Math.max(160, height - usedPadding.top - usedPadding.bottom)
  const centerX = usedPadding.left + usableW / 2
  const centerY = usedPadding.top + usableH / 2

  let minR = 0
  let maxR = 0
  let minF = 0
  let maxF = 0
  for (const point of collectHoleViewPoints(course, hole, player)) {
    const local = toLocalMeters(point, origin)
    const rotated = rotateToHole(local.east, local.north, bearingDeg)
    minR = Math.min(minR, rotated.right)
    maxR = Math.max(maxR, rotated.right)
    minF = Math.min(minF, rotated.forward)
    maxF = Math.max(maxF, rotated.forward)
  }

  const spanR = Math.max(40, maxR - minR + 24)
  const spanF = Math.max(80, maxF - minF + 32)
  const idealMpp = Math.max(spanR / usableW, spanF / usableH)
  const chosen = chooseZoom(origin.lat, idealMpp)
  const cover = Math.ceil(Math.hypot(width, height) + TILE_SIZE * 2)

  return {
    width,
    height,
    origin,
    bearingDeg,
    metersPerPx: chosen.metersPerPx,
    zoom: chosen.zoom,
    scale: chosen.scale,
    centerX,
    centerY,
    cover,
  }
}

export function projectPoint(point: LatLng, view: HoleView): { x: number; y: number } {
  const local = toLocalMeters(point, view.origin)
  const rotated = rotateToHole(local.east, local.north, view.bearingDeg)
  return {
    x: view.centerX + rotated.right / view.metersPerPx,
    y: view.centerY - rotated.forward / view.metersPerPx,
  }
}

export function unprojectPoint(x: number, y: number, view: HoleView): LatLng {
  const right = (x - view.centerX) * view.metersPerPx
  const forward = (view.centerY - y) * view.metersPerPx
  const local = rotateFromHole(right, forward, view.bearingDeg)
  return fromLocalMeters(local.east, local.north, view.origin)
}

export function tilesForView(view: HoleView): MapTile[] {
  const originWorld = lngLatToWorld(view.origin, view.zoom)
  const half = view.cover / 2
  const minX = originWorld.x - half / view.scale
  const maxX = originWorld.x + half / view.scale
  const minY = originWorld.y - half / view.scale
  const maxY = originWorld.y + half / view.scale
  const x0 = Math.floor(minX / TILE_SIZE)
  const x1 = Math.floor(maxX / TILE_SIZE)
  const y0 = Math.floor(minY / TILE_SIZE)
  const y1 = Math.floor(maxY / TILE_SIZE)
  const maxIndex = 2 ** view.zoom - 1
  const tiles: MapTile[] = []
  for (let ty = y0; ty <= y1; ty += 1) {
    if (ty < 0 || ty > maxIndex) continue
    for (let tx = x0; tx <= x1; tx += 1) {
      const x = wrapTileX(tx, view.zoom)
      tiles.push({
        z: view.zoom,
        x,
        y: ty,
        left: tx * TILE_SIZE - originWorld.x + half,
        top: ty * TILE_SIZE - originWorld.y + half,
      })
    }
  }
  return tiles
}

export function measureFromPlayer(
  player: LatLng,
  target: LatLng,
  green: LatLng,
): { toTarget: number; toGreen: number } {
  return {
    toTarget: Math.round(yardsBetween(player, target)),
    toGreen: Math.round(yardsBetween(target, green)),
  }
}
