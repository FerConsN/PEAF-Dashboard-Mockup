import { clamp, config } from './config.js'
import { summarizeDiameterTimeline } from './diameterTimeline.js'
import { faultDefinitions } from './faults/FaultManager.js'
import { deviceControls } from './systemDefinition.js'

export function changeDeviceSetting(settings, key, value) {
  const device = deviceControls.find(({ enabledKey, settingKey }) => enabledKey === key || settingKey === key)
  if (!device) return settings
  if (key === device.enabledKey) return typeof value === 'boolean' ? { ...settings, [key]: value } : settings
  if (!Number.isFinite(value)) return settings
  const step = device.step ?? 1
  const bounded = clamp(value, device.min, device.max)
  return { ...settings, [key]: Number((Math.round(bounded / step) * step).toPrecision(12)) }
}

export function deviceCommands({ fanPercent, ...settings }) {
  return { ...settings, fanDuty: fanPercent / 100 }
}

export function defaultFaultSchedule() {
  return Object.keys(faultDefinitions).map((id) => ({
    id, enabled: false, onset: 120, duration: config.faults.defaultDuration, magnitude: config.faults[id],
  }))
}

export function dashboardSnapshot(twin) {
  return {
    signals: twin.getSignals(),
    samples: [...twin.diameterSamples],
    diameterTimeline: summarizeDiameterTimeline(twin.diameterLog, twin.config.simulation.loggingDt),
    history: [...twin.history],
    faultEvents: [...twin.faults.events],
  }
}

export function selectProcess({ settings, status, signals }) {
  const running = status === 'running'
  const extruding = running && signals.volumetricFlow > 0
  const sampling = running && signals.diameterValid
  const collecting = running && signals.takeUpSpeed >= config.diameter.minTakeUpSpeed
  let message = 'Enable devices and start the simulation.'
  if (status === 'paused') message = 'Simulation paused. Values and history are frozen.'
  if (status === 'completed') message = 'Run duration reached. Restart to repeat the run with the current settings.'
  if (running) {
    if (sampling) message = 'Drawing fiber and recording diameter.'
    else if (extruding && !collecting) message = 'Material is flowing. Diameter requires sufficient take-up speed.'
    else if (signals.feedSpeed === 0) message = 'Material feed is stopped. No new diameter readings.'
    else if (signals.meltingEfficiency === 0) message = 'Material is below the modeled melting threshold.'
    else message = 'Diameter measurement is unavailable under the current process conditions.'
  }
  const deviceState = (on, active) => ({
    active,
    label: active ? 'Operating' : !on ? 'OFF' : status === 'paused' ? 'Paused' : status === 'completed' ? 'Stopped' : running ? 'Waiting' : 'Ready',
  })
  return {
    sampling, collecting, message,
    stages: {
      feed: deviceState(settings.extruderOn, running && signals.feedSpeed > 0),
      'hot-end': deviceState(settings.heaterOn, running && signals.heaterDutyEffective > 0),
      cooling: deviceState(settings.fanOn, running && signals.fanDutyEffective > 0),
      measurement: { active: sampling, label: sampling ? 'Sampling' : 'Standby' },
      collection: collecting && !settings.spoolOn
        ? { active: true, label: 'Coasting' } : deviceState(settings.spoolOn, collecting),
    },
  }
}
