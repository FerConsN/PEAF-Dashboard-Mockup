import { faultDefinitions } from '../simulation/faults/FaultManager.js'

function ScheduleField({ label, value, min, max, step, onChange }) {
  function commit(event) {
    const input = event.currentTarget
    if (Number.isFinite(input.valueAsNumber) && input.validity.valid) onChange(input.valueAsNumber)
    else input.value = value
  }

  return (
    <label className="fault-field">
      {label}
      <input key={value} type="number" defaultValue={value} min={min} max={max} step={step} onBlur={commit}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
    </label>
  )
}

export default function FaultControls({ faults, activeFaults, events, onChange }) {
  return (
    <details className="fault-controls">
      <summary>Fault injection{activeFaults.length > 0 && ` · ${activeFaults.length} active`}</summary>
      <p className="help-text">Schedule faults in simulated seconds from the start of the run.</p>
      {faults.map(({ id, enabled, onset, duration, magnitude }) => {
        const { label } = faultDefinitions[id]
        const isOffset = id === 'thermistorDrift'
        const active = activeFaults.includes(id)
        return (
          <fieldset key={id} className="fault-row">
            <legend>{label}{active && <small className="active-fault">Active</small>}</legend>
            <label className="fault-toggle"><input type="checkbox" checked={enabled} onChange={(event) => onChange(id, { enabled: event.target.checked })} /> Enable</label>
            <div className="fault-fields">
              <ScheduleField label="Onset (s)" value={onset} min={0} max={Number.MAX_SAFE_INTEGER} step={0.01} onChange={(value) => onChange(id, { onset: value })} />
              <ScheduleField label="Duration (s)" value={duration} min={0.01} max={Number.MAX_SAFE_INTEGER} step={0.01} onChange={(value) => onChange(id, { duration: value })} />
              <ScheduleField label={isOffset ? 'Offset (°C)' : 'Health factor'} value={magnitude} min={isOffset ? undefined : 0}
                max={isOffset ? undefined : 1} step={0.01} onChange={(value) => onChange(id, { magnitude: value })} />
            </div>
          </fieldset>
        )
      })}
      {events.length > 0 && (
        <ul className="fault-events" aria-label="Recent fault events">
          {events.slice(-6).map(({ id, type, time }, index) => (
            <li key={`${id}-${type}-${time}-${index}`}>{time.toFixed(2)} s · {faultDefinitions[id].label} {type}</li>
          ))}
        </ul>
      )}
    </details>
  )
}
