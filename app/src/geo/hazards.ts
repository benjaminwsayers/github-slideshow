import type { CourseData, HoleData, LatLng, PolygonFeature } from '../course/types'
import {
  alongTrackYards,
  crossTrackYards,
  distanceToPolygonYards,
  distanceToPolylineYards,
  yardsBetween,
} from './distance'

export type HazardKind = 'bunker' | 'water'

export interface HazardCarry {
  kind: HazardKind
  osmId: number
  carryYds: number
  side: 'left' | 'right' | 'on'
  lateralYds: number
}

function sideFromCross(cross: number): 'left' | 'right' | 'on' {
  if (Math.abs(cross) < 4) return 'on'
  return cross > 0 ? 'left' : 'right'
}

function hazardOnShotLine(
  player: LatLng,
  target: LatLng,
  feature: PolygonFeature,
  kind: HazardKind,
  maxLateralYds: number,
): HazardCarry | null {
  const shotLen = yardsBetween(player, target)
  if (shotLen < 8) return null
  const along = alongTrackYards(feature.center, player, target)
  const cross = crossTrackYards(feature.center, player, target)
  const lateral = Math.abs(cross)
  if (along < 8 || along > shotLen + 25) return null
  if (lateral > maxLateralYds) return null
  const carry = Math.max(0, Math.round(distanceToPolygonYards(player, feature.polygon)))
  return {
    kind,
    osmId: feature.osmId,
    carryYds: carry,
    side: sideFromCross(cross),
    lateralYds: Math.round(lateral),
  }
}

function nearestCarry(carries: HazardCarry[]): HazardCarry | null {
  if (carries.length === 0) return null
  return carries.reduce((best, item) => (item.carryYds < best.carryYds ? item : best))
}

export function hazardsAlongShot(
  course: CourseData,
  hole: HoleData,
  player: LatLng,
): { bunker: HazardCarry | null; water: HazardCarry | null; bunkers: HazardCarry[]; waters: HazardCarry[] } {
  const target = hole.green.center
  const bunkerFeatures: PolygonFeature[] = [
    ...hole.nearbyBunkers,
    ...course.features.bunkers.filter(
      (bunker) => yardsBetween(bunker.center, hole.green.center) < 80 || yardsBetween(bunker.center, hole.tee.position) < 280,
    ),
  ]
  const seen = new Set<number>()
  const bunkers: HazardCarry[] = []
  for (const bunker of bunkerFeatures) {
    if (seen.has(bunker.osmId)) continue
    seen.add(bunker.osmId)
    const hit = hazardOnShotLine(player, target, bunker, 'bunker', 32)
    if (hit) bunkers.push(hit)
  }

  const waters: HazardCarry[] = []
  for (const water of course.features.water) {
    const hit = hazardOnShotLine(player, target, water, 'water', 40)
    if (hit) waters.push(hit)
  }
  for (const stream of course.features.streams) {
    const near = stream.some((point) => {
      const along = alongTrackYards(point, player, target)
      const cross = Math.abs(crossTrackYards(point, player, target))
      const shotLen = yardsBetween(player, target)
      return along > 8 && along < shotLen + 20 && cross < 35
    })
    if (!near) continue
    const carry = Math.round(distanceToPolylineYards(player, stream))
    waters.push({
      kind: 'water',
      osmId: -1,
      carryYds: carry,
      side: 'on',
      lateralYds: 0,
    })
  }

  bunkers.sort((a, b) => a.carryYds - b.carryYds)
  waters.sort((a, b) => a.carryYds - b.carryYds)
  return {
    bunker: nearestCarry(bunkers),
    water: nearestCarry(waters),
    bunkers,
    waters,
  }
}

export function nearbyFairways(course: CourseData, hole: HoleData): PolygonFeature[] {
  return course.features.fairways.filter((fairway) => {
    const toTee = yardsBetween(fairway.center, hole.tee.position)
    const toGreen = yardsBetween(fairway.center, hole.green.center)
    return toTee < 320 || toGreen < 220
  })
}

export function nearbyWater(course: CourseData, hole: HoleData): PolygonFeature[] {
  return course.features.water.filter((water) => {
    const toTee = yardsBetween(water.center, hole.tee.position)
    const toGreen = yardsBetween(water.center, hole.green.center)
    return toTee < 280 || toGreen < 180
  })
}
