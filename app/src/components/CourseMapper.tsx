import { useEffect, useMemo, useRef, useState } from 'react'
import rawNewMills from '../data/new-mills.json'
import {
  auditCourse,
  classifyHole,
  formatDelta,
  holeStripStatus,
  mapperCourseToJson,
  nextUnverifiedHole,
  completeHoleGeometry,
  parseMapperCourse,
  setPin,
  signOffHole,
  updateHole,
  type MapperCourse,
  type MapperHole,
  type MapperPinId,
} from '../lib/courseMapper'
import type { LatLng } from '../course/types'
import { MapperMap } from './MapperMap'

const STORAGE_KEY = 'new-mills-caddie:mapper'

interface CourseMapperProps {
  onClose: () => void
}

function loadInitialCourse(): MapperCourse {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return parseMapperCourse(JSON.parse(saved) as unknown)
  } catch {
    // Fall through to the bundled New Mills card.
  }
  return parseMapperCourse(rawNewMills)
}

function downloadJson(course: MapperCourse) {
  const blob = new Blob([mapperCourseToJson(course)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${course.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'course'}-mapped.json`
  link.click()
  URL.revokeObjectURL(url)
}

export function CourseMapper({ onClose }: CourseMapperProps) {
  const [course, setCourse] = useState<MapperCourse>(() => loadInitialCourse())
  const [holeNumber, setHoleNumber] = useState(1)
  const [importOpen, setImportOpen] = useState(false)
  const [paste, setPaste] = useState('')
  const [notice, setNotice] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const hole = course.holes.find((item) => item.number === holeNumber) ?? course.holes[0]
  const audit = useMemo(() => (hole ? classifyHole(hole) : null), [hole])
  const courseAudit = useMemo(() => auditCourse(course), [course])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, mapperCourseToJson(course))
  }, [course])

  if (!hole || !audit) {
    return <div className="boot">No holes in this course JSON.</div>
  }

  const activeHole = hole

  function patchHole(patch: Partial<MapperHole>) {
    setCourse((prev) => {
      const updated = updateHole(prev, activeHole.number, patch)
      return {
        ...updated,
        holes: updated.holes.map((item) =>
          item.number === activeHole.number ? completeHoleGeometry(item) : item,
        ),
      }
    })
  }

  function movePin(pin: MapperPinId, point: LatLng) {
    setCourse((prev) => ({
      ...prev,
      holes: prev.holes.map((item) => (item.number === activeHole.number ? setPin(item, pin, point) : item)),
    }))
  }

  function applyImported(raw: unknown) {
    const next = parseMapperCourse(raw)
    setCourse(next)
    setHoleNumber(next.holes[0]?.number ?? 1)
    setImportOpen(false)
    setPaste('')
    setNotice(`Loaded ${next.holes.length} holes from draft JSON.`)
  }

  async function copyJson() {
    const json = mapperCourseToJson(course)
    try {
      await navigator.clipboard.writeText(json)
      setNotice('Copied verified JSON.')
    } catch {
      setNotice('Clipboard unavailable. Use Download JSON.')
    }
  }

  function signOff() {
    const next = signOffHole(course, activeHole.number)
    setCourse(next)
    setHoleNumber(nextUnverifiedHole(next, activeHole.number))
  }

  return (
    <section className="mapper" data-mapper="true">
      <header className="mapper-top">
        <div className="mapper-top-row">
          <button type="button" className="mapper-ghost" onClick={onClose}>
            Close
          </button>
          <div className="mapper-title">
            <strong>Course Mapper</strong>
            <span>
              {course.name} · {courseAudit.signedOff}/18 signed off
            </span>
          </div>
          <button type="button" className="mapper-ghost" onClick={() => setHoleNumber(2)}>
            Hole 2
          </button>
        </div>
        <p className="mapper-legend">Tee · Fwy · F/C/B green</p>
        <div className="mapper-strip" role="tablist" aria-label="Holes">
          {course.holes.map((item) => {
            const status = holeStripStatus(item)
            return (
              <button
                key={item.number}
                type="button"
                role="tab"
                aria-selected={item.number === activeHole.number}
                className={`mapper-hole${item.number === activeHole.number ? ' on' : ''}`}
                onClick={() => setHoleNumber(item.number)}
              >
                <span className={`mapper-dot ${status}`} />
                {item.number}
              </button>
            )
          })}
        </div>
      </header>

      <MapperMap hole={activeHole} onMovePin={movePin} />

      <footer className="mapper-bottom">
        <div className="mapper-stats">
          <div>
            <span>Mapped</span>
            <strong>{audit.mappedYards ?? '—'}</strong>
          </div>
          <div>
            <span>Card</span>
            <strong>{activeHole.cardYards}</strong>
          </div>
          <div>
            <span>Δ</span>
            <strong>{audit.deltaYards == null ? '—' : formatDelta(audit.deltaYards)}</strong>
          </div>
          <div>
            <span>Depth</span>
            <strong>{audit.greenDepthYards ?? '—'}</strong>
          </div>
        </div>
        <p className={`mapper-reason ${audit.status}`}>
          {activeHole.signedOff ? 'Signed off' : audit.status} · {audit.reason}
        </p>
        <div className="mapper-fields">
          <label>
            Par
            <input
              type="number"
              min={3}
              max={6}
              value={activeHole.par}
              onChange={(event) => patchHole({ par: Number(event.target.value) || activeHole.par, signedOff: false })}
            />
          </label>
          <label>
            SI
            <input
              type="number"
              min={1}
              max={18}
              value={activeHole.si}
              onChange={(event) => patchHole({ si: Number(event.target.value) || activeHole.si, signedOff: false })}
            />
          </label>
          <label>
            Card yds
            <input
              type="number"
              min={50}
              max={700}
              value={activeHole.cardYards}
              onChange={(event) =>
                patchHole({ cardYards: Number(event.target.value) || activeHole.cardYards, signedOff: false })
              }
            />
          </label>
        </div>
        <button type="button" className="mapper-signoff" onClick={signOff}>
          Sign off hole
        </button>
        <div className="mapper-actions">
          <button type="button" onClick={() => setImportOpen(true)}>
            Import Draft JSON
          </button>
          <button type="button" onClick={() => void copyJson()}>
            Copy Verified JSON
          </button>
          <button type="button" onClick={() => downloadJson(course)}>
            Download JSON
          </button>
        </div>
        {notice && <p className="mapper-notice">{notice}</p>}
      </footer>

      {importOpen && (
        <div className="mapper-modal" role="dialog" aria-label="Import draft JSON">
          <div className="mapper-modal-card">
            <h2>Import Draft JSON</h2>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                void file.text().then((text) => {
                  try {
                    applyImported(JSON.parse(text) as unknown)
                  } catch (error) {
                    setNotice(error instanceof Error ? error.message : 'Could not parse JSON')
                  }
                })
              }}
            />
            <textarea
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
              placeholder="Or paste course JSON"
              rows={8}
            />
            <div className="mapper-actions">
              <button
                type="button"
                onClick={() => {
                  try {
                    applyImported(JSON.parse(paste) as unknown)
                  } catch (error) {
                    setNotice(error instanceof Error ? error.message : 'Could not parse JSON')
                  }
                }}
              >
                Load pasted JSON
              </button>
              <button type="button" onClick={() => setImportOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
