import type { LatLng } from '../course/types'

export const TILE_SIZE = 256
const EARTH_CIRCUMFERENCE_M = 40075016.68557849

export function clampLat(lat: number): number {
  return Math.max(-85.05112878, Math.min(85.05112878, lat))
}

export function lngLatToWorld(point: LatLng, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom
  const lat = clampLat(point.lat)
  const sin = Math.sin((lat * Math.PI) / 180)
  return {
    x: ((point.lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  }
}

export function worldToLngLat(x: number, y: number, zoom: number): LatLng {
  const scale = TILE_SIZE * 2 ** zoom
  const lng = (x / scale) * 360 - 180
  const n = Math.PI - (2 * Math.PI * y) / scale
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(n))
  return { lat, lng }
}

export function metersPerPixel(lat: number, zoom: number): number {
  return (EARTH_CIRCUMFERENCE_M * Math.cos((clampLat(lat) * Math.PI) / 180)) / (TILE_SIZE * 2 ** zoom)
}

export function wrapTileX(x: number, zoom: number): number {
  const max = 2 ** zoom
  return ((x % max) + max) % max
}

export interface MapTile {
  z: number
  x: number
  y: number
  left: number
  top: number
}

export function esriWorldImageryUrl(tile: Pick<MapTile, 'z' | 'x' | 'y'>): string {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${tile.z}/${tile.y}/${tile.x}`
}
