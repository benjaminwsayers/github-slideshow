import { useEffect, useMemo, useRef, useState } from 'react'
import type { CourseData, HoleData, LatLng, PolygonFeature } from '../course/types'
import type { HazardCarry } from '../geo/hazards'
import { nearbyFairways, nearbyWater } from '../geo/hazards'
import {
  buildHoleView,
  measureFromPlayer,
  projectPoint,
  tilesForView,
  unprojectPoint,
  type HoleView,
} from '../geo/holeView'
import { esriWorldImageryUrl } from '../geo/mercator'

interface SatelliteHoleProps {
  course: CourseData
  hole: HoleData
  player: LatLng
  target: LatLng | null
  bunker: HazardCarry | null
  water: HazardCarry | null
  onTarget: (point: LatLng | null) => void
}

function pathFor(polygon: LatLng[], view: HoleView): string {
  return polygon
    .map((point, index) => {
      const xy = projectPoint(point, view)
      return `${index === 0 ? 'M' : 'L'}${xy.x.toFixed(1)},${xy.y.toFixed(1)}`
    })
    .join(' ')
    .concat(' Z')
}

function hazardPoint(
  course: CourseData,
  hole: HoleData,
  hazard: HazardCarry,
): LatLng | null {
  if (hazard.kind === 'bunker') {
    const bunker =
      hole.nearbyBunkers.find((item) => item.osmId === hazard.osmId) ??
      course.features.bunkers.find((item) => item.osmId === hazard.osmId)
    return bunker?.center ?? null
  }
  if (hazard.osmId === -1) return null
  return course.features.water.find((item) => item.osmId === hazard.osmId)?.center ?? null
}

function FallbackShapes({
  course,
  hole,
  view,
}: {
  course: CourseData
  hole: HoleData
  view: HoleView
}) {
  const fairways = nearbyFairways(course, hole)
  const waters = nearbyWater(course, hole)
  return (
    <svg className="sat-fallback" viewBox={`0 0 ${view.width} ${view.height}`} aria-hidden="true">
      <rect width={view.width} height={view.height} fill="#2A3A2C" />
      {fairways.map((fairway: PolygonFeature) => (
        <path key={fairway.osmId} d={pathFor(fairway.polygon, view)} fill="#3F5A3C" />
      ))}
      {waters.map((water) => (
        <path key={water.osmId} d={pathFor(water.polygon, view)} fill="#2D5A6B" />
      ))}
      {hole.nearbyBunkers.map((bunker) => (
        <path key={bunker.osmId} d={pathFor(bunker.polygon, view)} fill="#C2B08A" />
      ))}
      <path d={pathFor(hole.green.polygon, view)} fill="#4F8A58" />
    </svg>
  )
}

export function SatelliteHole({
  course,
  hole,
  player,
  target,
  bunker,
  water,
  onTarget,
}: SatelliteHoleProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ width: 390, height: 844 })
  const [failed, setFailed] = useState(0)
  const [loaded, setLoaded] = useState(0)
  const tileRootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const update = () => {
      const rect = node.getBoundingClientRect()
      setSize({
        width: Math.max(1, Math.round(rect.width)),
        height: Math.max(1, Math.round(rect.height)),
      })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const view = useMemo(
    () => buildHoleView(course, hole, player, size.width, size.height),
    [course, hole, player, size.width, size.height],
  )
  const tiles = useMemo(() => tilesForView(view), [view])

  useEffect(() => {
    setFailed(0)
    setLoaded(0)
    const root = tileRootRef.current
    if (!root) return
    const images = [...root.querySelectorAll('img')]
    let nextLoaded = 0
    let nextFailed = 0
    for (const image of images) {
      if (!image.complete) continue
      if (image.naturalWidth > 0) nextLoaded += 1
      else nextFailed += 1
    }
    if (nextLoaded) setLoaded(nextLoaded)
    if (nextFailed) setFailed(nextFailed)
  }, [view.zoom, view.origin.lat, view.origin.lng, hole.number, size.width, size.height, tiles.length])

  const tee = projectPoint(hole.tee.position, view)
  const green = projectPoint(hole.green.center, view)
  const me = projectPoint(player, view)
  const aim = target ? projectPoint(target, view) : green
  const measured = target ? measureFromPlayer(player, target, hole.green.center) : null
  const tilesReady = loaded > 0 && failed < tiles.length
  const showFallback = !tilesReady || failed >= Math.max(1, Math.ceil(tiles.length * 0.6))

  const hazardTags = [bunker, water]
    .filter((item): item is HazardCarry => item != null)
    .map((item) => {
      const point = hazardPoint(course, hole, item)
      return point ? { item, xy: projectPoint(point, view) } : null
    })
    .filter((item): item is { item: HazardCarry; xy: { x: number; y: number } } => item != null)

  return (
    <div
      ref={rootRef}
      className="sat-hole"
      data-tiles-loaded={tilesReady ? 'true' : 'false'}
      data-tile-count={tiles.length}
    >
      {showFallback && <FallbackShapes course={course} hole={hole} view={view} />}
      <div
        ref={tileRootRef}
        className="sat-rotator"
        style={{
          width: view.cover,
          height: view.cover,
          left: view.centerX,
          top: view.centerY,
          transform: `translate(-50%, -50%) rotate(${-view.bearingDeg}deg) scale(${view.scale})`,
        }}
      >
        {tiles.map((tile) => (
          <img
            key={`${tile.z}-${tile.x}-${tile.y}-${tile.left}-${tile.top}`}
            className="sat-tile"
            src={esriWorldImageryUrl(tile)}
            alt=""
            draggable={false}
            style={{ left: tile.left, top: tile.top }}
            onLoad={() => setLoaded((count) => count + 1)}
            onError={() => setFailed((count) => count + 1)}
          />
        ))}
      </div>
      <svg
        className="sat-overlay"
        viewBox={`0 0 ${view.width} ${view.height}`}
        role="img"
        aria-label={`Hole ${hole.number} satellite view`}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          const x = ((event.clientX - rect.left) / rect.width) * view.width
          const y = ((event.clientY - rect.top) / rect.height) * view.height
          if (target) {
            const current = projectPoint(target, view)
            if (Math.hypot(current.x - x, current.y - y) < 28) {
              onTarget(null)
              return
            }
          }
          onTarget(unprojectPoint(x, y, view))
        }}
      >
        <line
          x1={me.x}
          y1={me.y}
          x2={aim.x}
          y2={aim.y}
          stroke="rgba(255,255,255,0.92)"
          strokeWidth="1.4"
        />
        {target && (
          <line
            x1={aim.x}
            y1={aim.y}
            x2={green.x}
            y2={green.y}
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1.1"
            strokeDasharray="4 5"
          />
        )}
        {hazardTags.map(({ item, xy }) => (
          <g key={`${item.kind}-${item.osmId}`} transform={`translate(${xy.x}, ${xy.y})`}>
            <rect x="-22" y="-11" width="44" height="18" rx="9" fill="rgba(20,24,21,0.62)" />
            <text
              textAnchor="middle"
              y="3"
              fill="#FCFBF8"
              fontSize="10"
              fontFamily="Inter, sans-serif"
            >
              {item.carryYds}
            </text>
          </g>
        ))}
        <circle cx={tee.x} cy={tee.y} r="3.2" fill="#FCFBF8" opacity="0.9" />
        <g transform={`translate(${green.x}, ${green.y})`}>
          <circle r="4.2" fill="#FCFBF8" />
          <path d="M0.6,-1.2 V-13" stroke="#FCFBF8" strokeWidth="1.3" />
          <path d="M0.6,-13 L8.5,-10.2 L0.6,-7.4 Z" fill="#FCFBF8" />
        </g>
        <circle cx={me.x} cy={me.y} r="6.2" fill="#1B4332" stroke="#FCFBF8" strokeWidth="1.6" />
        {target && measured && (
          <g
            className="sat-reticle"
            transform={`translate(${aim.x}, ${aim.y})`}
            onClick={(event) => {
              event.stopPropagation()
              onTarget(null)
            }}
          >
            <circle r="16" fill="none" stroke="#FCFBF8" strokeWidth="1.4" />
            <circle r="2.4" fill="#FCFBF8" />
            <path d="M0,-22 V-12 M0,12 V22 M-22,0 H-12 M12,0 H22" stroke="#FCFBF8" strokeWidth="1.3" />
            <g transform="translate(22, -28)">
              <rect x="0" y="0" width="78" height="36" rx="10" fill="rgba(20,24,21,0.78)" />
              <text x="10" y="15" fill="#FCFBF8" fontSize="13" fontFamily="Space Grotesk, sans-serif">
                {measured.toTarget}
              </text>
              <text x="10" y="29" fill="rgba(252,251,248,0.72)" fontSize="11" fontFamily="Inter, sans-serif">
                {measured.toGreen} to pin
              </text>
            </g>
          </g>
        )}
      </svg>
      <p className="sat-credit">Imagery © Esri</p>
    </div>
  )
}
