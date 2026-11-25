const playbackSpeeds = [0.25, 0.5, 1, 2, 5, 10]
const startLabels = { paused: 'Resume simulation', completed: 'Restart simulation' }

export default function SimulationControls({ status, elapsed, mode, playbackSpeed, duration, message, onChangeMode, onChangePlaybackSpeed, onChangeDuration, onStart, onPause, onReset }) {
  function commitDuration(event) {
    const input = event.currentTarget
    if (input.validity.badInput || !input.validity.valid) input.value = duration ?? ''
    else onChangeDuration(input.value === '' ? null : input.valueAsNumber)
  }

  return (
    <section className="simulation-controls" aria-label="Simulation controls">
      <div className="simulation-actions">
        <button type="button" className="button-primary" disabled={status === 'running'} onClick={onStart}>{startLabels[status] ?? 'Start simulation'}</button>
        <button type="button" className="button-secondary" disabled={status !== 'running'} onClick={onPause}>Pause simulation</button>
        <button type="button" className="button-secondary" onClick={onReset}>Reset simulation</button>
        <label className="simulation-option">Initial conditions
          <select value={mode} disabled={status === 'running' || status === 'paused'} onChange={(event) => onChangeMode(event.target.value)}>
            <option value="cold">Cold start</option>
            <option value="steady">Healthy steady state</option>
          </select>
        </label>
        <label className="simulation-option">Playback speed
          <select value={playbackSpeed} onChange={(event) => onChangePlaybackSpeed(Number(event.target.value))}>
            {playbackSpeeds.map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
        </label>
        <label className="simulation-option">Run duration (s)
          <input key={duration} type="number" min="0.01" max="1000000000" step="0.01" defaultValue={duration ?? ''} placeholder="Unlimited"
            onBlur={commitDuration} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
        </label>
        <span className="simulation-clock">Simulated time · {elapsed.toFixed(status === 'completed' ? 2 : 1)} s</span>
      </div>
      <p className="simulation-message" role="status">{message}</p>
    </section>
  )
}
