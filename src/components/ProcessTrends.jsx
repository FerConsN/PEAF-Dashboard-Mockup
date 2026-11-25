import Panel from './Panel.jsx'

const plots = [
  { title: 'Spool motor duty', unit: '%', key: 'spoolDutyCommanded', label: 'Commanded', secondary: 'spoolDutyEffective', secondaryLabel: 'Effective', domain: [0, 100] },
  { title: 'Spool speed', unit: 'rpm', key: 'spoolSpeedMeasured', label: 'Measured', secondary: 'spoolSpeedActual', secondaryLabel: 'Actual', minSpan: 5 },
  { title: 'Heater duty', unit: '%', key: 'heaterDutyCommanded', label: 'Commanded', secondary: 'heaterDutyEffective', secondaryLabel: 'Effective', domain: [0, 100] },
  { title: 'Hot-end temperature', unit: '°C', key: 'temperatureMeasured', label: 'Measured', secondary: 'temperatureActual', secondaryLabel: 'Actual', minSpan: 5 },
  { title: 'Measured fiber diameter', unit: 'mm', key: 'measuredDiameter', minSpan: 0.02, decimals: 3 },
]

const bounds = { left: 46, right: 382, top: 12, bottom: 94 }

function axisDomain(history, plot) {
  if (plot.domain) return plot.domain
  let min = Infinity
  let max = -Infinity
  for (const sample of history) {
    for (const key of [plot.key, plot.secondary]) {
      const value = sample[key]
      if (!Number.isFinite(value)) continue
      min = Math.min(value, min)
      max = Math.max(value, max)
    }
  }
  if (min === Infinity) return [0, plot.minSpan]
  const padding = Math.max(plot.minSpan / 2, (max - min) * 0.07)
  return [min >= 0 ? Math.max(0, min - padding) : min - padding, max + padding]
}

function SignalPlot({ plot, history, signals }) {
  const { left, right, top, bottom } = bounds
  const [min, max] = axisDomain(history, plot)
  const start = history[0]?.time ?? 0
  const end = history.at(-1)?.time ?? start
  const timeSpan = end - start || 1
  const y = (value) => bottom - (value - min) / (max - min) * (bottom - top)
  const digits = plot.decimals ?? 1
  const latest = signals[plot.key]?.toFixed(digits)

  function line(key) {
    let path = ''
    let drawing = false
    for (const sample of history) {
      const value = sample[key]
      if (!Number.isFinite(value)) {
        drawing = false
        continue
      }
      const x = left + (sample.time - start) / timeSpan * (right - left)
      path += `${drawing ? 'L' : 'M'}${x.toFixed(2)} ${y(value).toFixed(2)}`
      if (!drawing) path += 'h0'
      drawing = true
    }
    return path
  }

  const primaryPath = line(plot.key)
  return (
    <figure className="signal-plot">
      <figcaption><strong>{plot.title}</strong><span>{latest === undefined ? '—' : `${latest} ${plot.unit}`}</span></figcaption>
      <svg viewBox="0 0 400 119" role="img" aria-label={`${plot.title} in ${plot.unit} over simulated time${primaryPath ? '' : ', awaiting samples'}`}>
        {[min, (min + max) / 2, max].map((tick) => (
          <g key={tick}>
            <path className="trend-grid" d={`M${left} ${y(tick)}H${right}`} />
            <text x={left - 6} y={y(tick) + 3} textAnchor="end">{tick.toFixed(digits)}</text>
          </g>
        ))}
        {plot.secondary && <path className="trend-trace trend-secondary" d={line(plot.secondary)} />}
        <path className="trend-trace" d={primaryPath} />
        {!primaryPath && <text x={(left + right) / 2} y={(top + bottom) / 2 - 5} textAnchor="middle">Awaiting samples</text>}
        <text x={left} y="113">{start.toFixed(1)} s</text>
        {end > start && <text x={right} y="113" textAnchor="end">{end.toFixed(1)} s</text>}
      </svg>
      {plot.secondary && <div className="trend-legend"><span>{plot.label}</span><span>{plot.secondaryLabel}</span></div>}
    </figure>
  )
}

export default function ProcessTrends({ history, signals }) {
  return (
    <Panel id="trends-title" eyebrow="Data logging" title="Process trends">
      <div className="trend-grid-layout">
        {plots.map((plot) => <SignalPlot key={plot.key} plot={plot} signals={signals} history={history} />)}
      </div>
    </Panel>
  )
}
