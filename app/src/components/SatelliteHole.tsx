import { useEffect, useMemo, useRef, useState } from 'react'
import type { CourseData, HoleData, LatLng, PolygonFeature } from '../course/types'
import type { HazardCarry } from '../geo/hazards'
import { nearbyFairways, nearbyWater } from '../geo/hazards'
import { yardsBetween } from '../geo/distance'
import { greenFrontBack } from '../geo/greenYardages'
import {
  buildHoleView,
  measureFromPlayer,
  paddingForFraming,
  projectPoint,
  tilesForView,
  unprojectPoint,
  type HoleFraming,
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
  framing: HoleFraming
  measureEnabled: boolean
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

function midpoint(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function perpOffset(
  a: { x: number; y: number },
  b: { x: number; y: number },
  dist: number,
): { x: number; y: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  return { x: (-dy / len) * dist, y: (dx / len) * dist }
}

function ShotPill({ x, y, yards }: { x: number; y: number; yards: number }) {
  const label = String(yards)
  const width = Math.max(38, label.length * 11 + 16)
  return (
    <g className="sat-shot-pill" transform={`translate(${x}, ${y})`}>
      <rect
        x={-width / 2}
        y="-12"
        width={width}
        height="24"
        rx="12"
        fill="rgba(16, 18, 16, 0.88)"
        stroke="#FFFFFF"
        strokeWidth="1.7"
      />
      <text
        textAnchor="middle"
        y="5"
        fill="#FFFFFF"
        fontSize="13"
        fontWeight="700"
        fontFamily="Space Grotesk, Inter, sans-serif"
      >
        {label}
      </text>
    </g>
  )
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
  framing,
  measureEnabled,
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
    () =>
      buildHoleView(
        course,
        hole,
        player,
        size.width,
        size.height,
        paddingForFraming(framing),
        framing,
      ),
    [course, hole, player, size.width, size.height, framing],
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
  const toPin = Math.round(yardsBetween(player, hole.green.center))
  const tilesReady = loaded > 0 && failed < tiles.length
  const showFallback = !tilesReady || failed >= Math.max(1, Math.ceil(tiles.length * 0.6))
  const greenSpan = useMemo(() => greenFrontBack(player, hole.green), [player, hole.green])
  const greenFront = projectPoint(greenSpan.front, view)
  const greenBack = projectPoint(greenSpan.back, view)
  const greenSide = perpOffset(greenFront, greenBack, 22)
  const depthStart = { x: greenFront.x + greenSide.x, y: greenFront.y + greenSide.y }
  const depthEnd = { x: greenBack.x + greenSide.x, y: greenBack.y + greenSide.y }
  const depthLabel = midpoint(depthStart, depthEnd)
  const depthTick = perpOffset(greenFront, greenBack, 7)

  const hazardTags = [bunker, water]
    .filter((item): item is HazardCarry => item != null)
    .map((item) => {
      const point = hazardPoint(course, hole, item)
      return point ? { item, xy: projectPoint(point, view) } : null
    })
    .filter((item): item is { item: HazardCarry; xy: { x: number; y: number } } => item != null)

  const firstSeg = target && measured ? midpoint(me, aim) : midpoint(me, green)
  const firstOff = target ? perpOffset(me, aim, 16) : perpOffset(me, green, 16)
  const secondSeg = target ? midpoint(aim, green) : null
  const secondOff = target ? perpOffset(aim, green, 16) : null

  return (
    <div
      ref={rootRef}
      className={`sat-hole${measureEnabled ? ' measuring' : ''}`}
      data-tiles-loaded={tilesReady ? 'true' : 'false'}
      data-tile-count={tiles.length}
      data-measure={measureEnabled ? 'true' : 'false'}
      data-framing={framing}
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
          if (!measureEnabled) return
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
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="1.2"
            strokeDasharray="4 5"
          />
        )}
        <ShotPill
          x={firstSeg.x + firstOff.x}
          y={firstSeg.y + firstOff.y}
          yards={target && measured ? measured.toTarget : toPin}
        />
        {target && measured && secondSeg && secondOff && (
          <ShotPill
            x={secondSeg.x + secondOff.x}
            y={secondSeg.y + secondOff.y}
            yards={measured.toGreen}
          />
        )}
        <g className="sat-green-depth" aria-label={`Green depth ${greenSpan.depthYds} yards`}>
          <line
            x1={depthStart.x}
            y1={depthStart.y}
            x2={depthEnd.x}
            y2={depthEnd.y}
            stroke="rgba(255,255,255,0.88)"
            strokeWidth="1.2"
            strokeDasharray="3 4"
          />
          <line
            x1={depthStart.x - depthTick.x}
            y1={depthStart.y - depthTick.y}
            x2={depthStart.x + depthTick.x}
            y2={depthStart.y + depthTick.y}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <line
            x1={depthEnd.x - depthTick.x}
            y1={depthEnd.y - depthTick.y}
            x2={depthEnd.x + depthTick.x}
            y2={depthEnd.y + depthTick.y}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <g transform={`translate(${depthLabel.x + greenSide.x * 0.55}, ${depthLabel.y + greenSide.y * 0.55})`}>
            <rect
              x="-14"
              y="-10"
              width="28"
              height="20"
              rx="10"
              fill="rgba(16, 18, 16, 0.82)"
              stroke="#FFFFFF"
              strokeWidth="1.3"
            />
            <text
              textAnchor="middle"
              y="4"
              fill="#FFFFFF"
              fontSize="11"
              fontWeight="700"
              fontFamily="Space Grotesk, Inter, sans-serif"
            >
              {greenSpan.depthYds}
            </text>
          </g>
        </g>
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
          </g>
        )}
      </svg>
      <p className="sat-credit">Imagery © Esri</p>
    </div>
  )
}
