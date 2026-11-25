import Panel from './Panel.jsx'

export default function SensorReadings({ signals, sampling }) {
  const readings = [
    { label: 'Hot-end temperature', value: signals.temperatureMeasured.toFixed(1), unit: '°C', detail: 'Simulated thermistor' },
    { label: 'Spool speed', value: signals.spoolSpeedMeasured.toFixed(1), unit: 'rpm', detail: 'Simulated encoder' },
    { label: 'Fiber diameter', value: signals.measuredDiameter?.toFixed(3), unit: 'mm', detail: sampling ? 'Sampling' : signals.diameterValid ? 'Current model reading' : 'Measurement unavailable' },
  ]
  return (
    <Panel id="sensors-title" eyebrow="Instrumentation" title="Simulated sensor readings" badge="Simulated">
      <div className="sensor-grid">
        {readings.map((sensor) => (
          <div className="sensor-card" key={sensor.label}>
            <p>{sensor.label}</p>
            <div className="sensor-value">{sensor.value ?? '—'}<span>{sensor.value !== undefined && sensor.unit}</span></div>
            <span className="sensor-detail">{sensor.detail}</span>
          </div>
        ))}
      </div>
    </Panel>
  )
}
