import { useEffect, useState } from 'react'
import type { LatLng } from '../course/types'

export interface GpsFix {
  position: LatLng | null
  accuracyM: number | null
  error: string | null
  watching: boolean
}

export function useGeolocation(enabled: boolean): GpsFix {
  const [fix, setFix] = useState<GpsFix>({
    position: null,
    accuracyM: null,
    error: null,
    watching: false,
  })

  useEffect(() => {
    if (!enabled) {
      setFix((prev) => ({ ...prev, watching: false }))
      return
    }
    if (!navigator.geolocation) {
      setFix({ position: null, accuracyM: null, error: 'GPS unavailable', watching: false })
      return
    }
    setFix((prev) => ({ ...prev, watching: true, error: null }))
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setFix({
          position: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          accuracyM: pos.coords.accuracy,
          error: null,
          watching: true,
        })
      },
      (err) => {
        setFix({
          position: null,
          accuracyM: null,
          error: err.message || 'GPS permission denied',
          watching: false,
        })
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 12000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [enabled])

  return fix
}
