import { useId } from 'react'
import Panel from './Panel.jsx'

const left = 25
const right = 475
const centerY = 80
const maxLineHeight = 132
const preferredUnitsPerMm = 660
const seconds = new Intl.NumberFormat('en', { maximumFractionDigits: 2, useGrouping: false })

export default function DiameterMonitor({ samples, elapsed, sampling }) {
  const gridId = useId()
  const latest = samples.at(-1)
  const reading = latest?.diameter.toFixed(3)
  const largestDiameter = samples.reduce((largest, { diameter }) => Math.max(largest, diameter), 0)
  // Keep one proportional scale for the whole frame, zooming out only to fit larger readings.
  const unitsPerMm = largestDiameter * preferredUnitsPerMm > maxLineHeight
    ? maxLineHeight / largestDiameter : preferredUnitsPerMm
  const frameStatus = !latest ? 'Awaiting samples' : sampling ? 'Sampling' : 'History held'

  return (
    <Panel id="diameter-title" eyebrow="Simulated diameter history" title="Fiber diameter" badge={frameStatus}>
      <div className="diameter-summary">
        <div className="diameter-value">{reading ?? '—'} {latest && <span>mm</span>}</div>
        <p>Latest recorded diameter</p>
      </div>
      <svg className="camera-frame diameter-observation" viewBox="0 0 500 160" role="img" aria-label={latest ? `Simulated diameter from 0 to ${seconds.format(elapsed)} seconds. Taller lines represent larger diameters. Latest recorded diameter ${reading} millimeters.` : frameStatus}>
        <defs>
          <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
            <path className="diameter-grid" d="M20 0H0V20" />
          </pattern>
        </defs>
        <rect width="500" height="160" fill={`url(#${gridId})`} />
        <line className="diameter-center-guide" x1={left} x2={right} y1={centerY} y2={centerY} />
        {[left, (left + right) / 2, right].map((x) => (
          <line key={x} className="diameter-time-guide" x1={x} x2={x} y1="9" y2="151" />
        ))}
        {samples.map((sample) => {
          const x = left + sample.time / (elapsed || 1) * (right - left)
          const halfHeight = sample.diameter * unitsPerMm / 2
          const isLatest = sample === latest
          return (
            <line key={sample.time} className={`diameter-fiber-stroke ${isLatest ? 'diameter-fiber-current' : 'diameter-fiber-history'}`}
              x1={x} x2={x} y1={centerY - halfHeight} y2={centerY + halfHeight}>
              <title>{seconds.format(sample.time)} s · {sample.diameter.toFixed(3)} mm</title>
            </line>
          )
        })}
      </svg>
      <div className="diameter-time-axis" aria-hidden="true">
        <span>0 s</span>
        <span>{elapsed >= 1 && `${seconds.format(elapsed / 2)} s`}</span>
        <span>{elapsed > 0 && `${seconds.format(elapsed)} s`}</span>
      </div>
      <p className="help-text">{latest
        ? 'Line height shows diameter over simulated time. The latest reading is highlighted.'
        : 'Diameter readings require material flow and take-up motion.'}</p>
    </Panel>
  )
}
