import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { LatLng } from '../course/types'
import { bearingDegrees, yardsBetween } from '../geo/distance'
import {
  projectPoint,
  tilesForView,
  unprojectPoint,
  type HoleView,
} from '../geo/holeView'
import { metersPerPixel, TILE_SIZE, esriWorldImageryUrl } from '../geo/mercator'
import {
  pinPoint,
  requiredPins,
  type MapperHole,
  type MapperPinId,
} from '../lib/courseMapper'

interface MapperMapProps {
  hole: MapperHole
  onMovePin: (pin: MapperPinId, point: LatLng) => void
}

function shortPinLabel(pin: MapperPinId): string {
  switch (pin) {
    case 'tee':
      return 'Tee'
    case 'fairway':
      return 'Fwy'
    case 'front':
      return 'F'
    case 'center':
      return 'C'
    case 'back':
      return 'B'
    default: {
      const exhaustive: never = pin
      return exhaustive
    }
  }
}

function labelOffset(pin: MapperPinId): { x: number; y: number } {
  switch (pin) {
    case 'tee':
      return { x: 0, y: -14 }
    case 'fairway':
      return { x: 0, y: -14 }
    case 'front':
      return { x: -14, y: 4 }
    case 'center':
      return { x: 0, y: -14 }
    case 'back':
      return { x: 14, y: 4 }
    default: {
      const exhaustive: never = pin
      return exhaustive
    }
  }
}

function pinColor(pin: MapperPinId): string {
  switch (pin) {
    case 'tee':
      return '#F4F1EA'
    case 'fairway':
      return '#E2C27A'
    case 'front':
      return '#8FCB9B'
    case 'center':
      return '#FCFBF8'
    case 'back':
      return '#D7E8C8'
    default: {
      const exhaustive: never = pin
      return exhaustive
    }
  }
}

function collectPoints(hole: MapperHole): LatLng[] {
  return requiredPins(hole)
    .map((pin) => pinPoint(hole, pin))
    .filter((point): point is LatLng => point != null)
}

function buildMapperView(hole: MapperHole, width: number, height: number): HoleView {
  const points = collectPoints(hole)
  const fallback = hole.greenCenter ?? hole.tee ?? { lat: 53.3753, lng: -2.0093 }
  const origin =
    points.length === 0
      ? fallback
      : {
          lat: points.reduce((sum, point) => sum + point.lat, 0) / points.length,
          lng: points.reduce((sum, point) => sum + point.lng, 0) / points.length,
        }
  const tee = hole.tee ?? fallback
  const green = hole.greenCenter ?? fallback
  const bearingDeg = bearingDegrees(tee, green)

  const padding = { top: 138, right: 28, bottom: 248, left: 28 }
  const usableW = Math.max(120, width - padding.left - padding.right)
  const usableH = Math.max(160, height - padding.top - padding.bottom)
  const centerX = padding.left + usableW / 2
  const centerY = padding.top + usableH / 2

  let maxSpan = 80
  for (const point of points.length ? points : [fallback]) {
    maxSpan = Math.max(maxSpan, yardsBetween(origin, point) * 2.4)
  }
  const idealMpp = Math.max(0.35, (maxSpan * 0.9144) / Math.min(usableW, usableH))
  let zoom = 17
  let best = Number.POSITIVE_INFINITY
  for (let candidate = 15; candidate <= 19; candidate += 1) {
    const native = metersPerPixel(origin.lat, candidate)
    const scale = native / idealMpp
    const penalty = scale > 1.08 ? (scale - 1) * 4 : Math.abs(1 - scale)
    if (penalty < best) {
      best = penalty
      zoom = candidate
    }
  }
  const native = metersPerPixel(origin.lat, zoom)
  const cover = Math.ceil(Math.hypot(width, height) + TILE_SIZE * 2)
  return {
    width,
    height,
    origin,
    bearingDeg,
    metersPerPx: idealMpp,
    zoom,
    scale: native / idealMpp,
    centerX,
    centerY,
    cover,
  }
}

export function MapperMap({ hole, onMovePin }: MapperMapProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const dragPin = useRef<MapperPinId | null>(null)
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

  const view = useMemo(() => buildMapperView(hole, size.width, size.height), [hole, size.width, size.height])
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

  const tilesReady = loaded > 0 && failed < tiles.length
  const showFallback = !tilesReady || failed >= Math.max(1, Math.ceil(tiles.length * 0.6))
  const pins = requiredPins(hole)
  const tee = hole.tee ? projectPoint(hole.tee, view) : null
  const fairway = hole.fairway ? projectPoint(hole.fairway, view) : null
  const center = hole.greenCenter ? projectPoint(hole.greenCenter, view) : null
  const front = hole.greenFront ? projectPoint(hole.greenFront, view) : null
  const back = hole.greenBack ? projectPoint(hole.greenBack, view) : null

  function clientToLatLng(event: PointerEvent<SVGSVGElement | SVGCircleElement>): LatLng | null {
    const svg = svgRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * view.width
    const y = ((event.clientY - rect.top) / rect.height) * view.height
    return unprojectPoint(x, y, view)
  }

  function handlePointerDown(pin: MapperPinId, event: PointerEvent<SVGCircleElement>) {
    event.preventDefault()
    event.stopPropagation()
    dragPin.current = pin
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    if (!dragPin.current) return
    const point = clientToLatLng(event)
    if (point) onMovePin(dragPin.current, point)
  }

  function handlePointerUp() {
    dragPin.current = null
  }

  return (
    <div ref={rootRef} className="mapper-map" data-tiles-loaded={tilesReady ? 'true' : 'false'}>
      {showFallback && <div className="mapper-fallback" aria-hidden="true" />}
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
        ref={svgRef}
        className="sat-overlay mapper-overlay"
        viewBox={`0 0 ${view.width} ${view.height}`}
        role="img"
        aria-label={`Hole ${hole.number} mapper`}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {tee && fairway && (
          <line x1={tee.x} y1={tee.y} x2={fairway.x} y2={fairway.y} stroke="rgba(255,255,255,0.92)" strokeWidth="1.6" />
        )}
        {fairway && center && (
          <line
            x1={fairway.x}
            y1={fairway.y}
            x2={center.x}
            y2={center.y}
            stroke="rgba(255,255,255,0.92)"
            strokeWidth="1.6"
          />
        )}
        {tee && center && !fairway && (
          <line x1={tee.x} y1={tee.y} x2={center.x} y2={center.y} stroke="rgba(255,255,255,0.92)" strokeWidth="1.6" />
        )}
        {front && back && (
          <line
            x1={front.x}
            y1={front.y}
            x2={back.x}
            y2={back.y}
            stroke="rgba(226, 194, 122, 0.95)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        )}
        {pins.map((pin) => {
          const point = pinPoint(hole, pin)
          if (!point) return null
          const xy = projectPoint(point, view)
          return (
            <g key={pin} transform={`translate(${xy.x}, ${xy.y})`}>
              <circle
                className="mapper-pin"
                r="16"
                fill="transparent"
                onPointerDown={(event) => handlePointerDown(pin, event)}
              />
              <circle r="7.5" fill={pinColor(pin)} stroke="#141815" strokeWidth="1.6" pointerEvents="none" />
              <text
                x={labelOffset(pin).x}
                y={labelOffset(pin).y}
                textAnchor="middle"
                fill="#FCFBF8"
                fontSize="11"
                fontWeight="700"
                fontFamily="Inter, sans-serif"
                pointerEvents="none"
              >
                {shortPinLabel(pin)}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="mapper-credit">Imagery © Esri</p>
    </div>
  )
}
