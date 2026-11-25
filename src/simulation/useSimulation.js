import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { DigitalTwin } from './engine.js'
import { defaultSettings, deviceControls } from './systemDefinition.js'
import { changeDeviceSetting, dashboardSnapshot, defaultFaultSchedule, deviceCommands, selectProcess } from './dashboardState.js'

const REFRESH_MS = 100
const MAX_STEPS_PER_REFRESH = 1000

export default function useSimulation() {
  const engine = useRef(null)
  if (engine.current === null) engine.current = new DigitalTwin({ commands: deviceCommands(defaultSettings) })

  const [settings, setSettings] = useState(defaultSettings)
  const [faults, setFaults] = useState(defaultFaultSchedule)
  const [status, setStatus] = useState('idle')
  const [mode, setMode] = useState('cold')
  const [playbackSpeed, setPlaybackSpeed] = useState(1)
  const [duration, setDuration] = useState(null)
  const [snapshot, setSnapshot] = useState(() => dashboardSnapshot(engine.current))

  const update = useEffectEvent((clock) => {
    if (status !== 'running') return
    const twin = engine.current
    const now = performance.now()
    const stepMs = twin.config.simulation.plantDt * 1000
    clock.pendingSteps += (now - clock.updatedAt) * playbackSpeed / stepMs
    clock.updatedAt = now
    const steps = Math.min(Math.floor(clock.pendingSteps), MAX_STEPS_PER_REFRESH)
    if (steps > 0) {
      clock.pendingSteps -= twin.advance(steps, { commands: deviceCommands(settings), faults, duration })
      setSnapshot(dashboardSnapshot(twin))
      if (twin.completed) setStatus('completed')
    }
  })

  useEffect(() => {
    if (status !== 'running') return undefined
    const clock = { updatedAt: performance.now(), pendingSteps: 0 }
    const timer = setInterval(() => update(clock), REFRESH_MS)
    return () => clearInterval(timer)
  }, [status])

  function start() {
    if (status === 'idle' || status === 'completed') {
      engine.current.reset({ mode, commands: deviceCommands(settings), faults, duration })
      setSnapshot(dashboardSnapshot(engine.current))
    }
    setStatus('running')
  }

  function reset() {
    engine.current.reset({ commands: deviceCommands(defaultSettings) })
    setSnapshot(dashboardSnapshot(engine.current))
    setSettings(defaultSettings)
    setFaults(defaultFaultSchedule())
    setMode('cold')
    setPlaybackSpeed(1)
    setDuration(null)
    setStatus('idle')
  }

  function changeMode(nextMode) {
    setMode(nextMode)
    if (nextMode === 'steady') {
      const enabledDevices = Object.fromEntries(deviceControls.map(({ enabledKey }) => [enabledKey, true]))
      setSettings((previous) => ({ ...previous, ...enabledDevices }))
    }
  }

  const state = { ...snapshot, status, settings, faults, mode, playbackSpeed, duration }
  return {
    state,
    process: selectProcess(state),
    changeSetting: (key, value) => setSettings((previous) => changeDeviceSetting(previous, key, value)),
    changeFault: (id, change) => setFaults((previous) => previous.map((fault) => fault.id === id ? { ...fault, ...change } : fault)),
    changeMode,
    changePlaybackSpeed: setPlaybackSpeed,
    changeDuration: setDuration,
    start,
    pause: () => setStatus('paused'),
    reset,
  }
}
