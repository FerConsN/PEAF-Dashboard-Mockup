import { config } from './config.js'

export const defaultSettings = {
  extruderOn: false,
  feedRPM: config.setpoints.feedRPM,
  heaterOn: false,
  temperature: config.setpoints.temperature,
  fanOn: false,
  fanPercent: config.setpoints.fanDuty * 100,
  spoolOn: false,
  spoolSpeed: config.setpoints.spoolSpeed,
}

export const deviceControls = [
  { id: 'extruder', name: 'Extruder', enabledKey: 'extruderOn', description: 'Motorized solid-stick feed', settingKey: 'feedRPM', settingLabel: 'Feed speed command', min: 0, max: 1, step: 0.01, unit: 'rpm' },
  { id: 'heater', name: 'Heater', enabledKey: 'heaterOn', description: 'Hot-end heater', settingKey: 'temperature', settingLabel: 'Temperature setpoint', min: 0, max: 300, unit: '°C' },
  { id: 'fan', name: 'Fan', enabledKey: 'fanOn', description: 'Air cooling for the extruded fiber', settingKey: 'fanPercent', settingLabel: 'Fan duty command', min: 0, max: 100, unit: '%' },
  { id: 'spool', name: 'DC spool motor', enabledKey: 'spoolOn', description: 'Take-up spool drive', settingKey: 'spoolSpeed', settingLabel: 'Spool speed setpoint', min: 0, max: 100, unit: 'rpm', hint: 'Healthy modeled speed at full duty is 59.9 rpm.' },
]

export const processStages = [
  { id: 'feed', name: 'Material feed', detail: 'Solid thermoplastic stick · motorized feed', enabledKey: 'extruderOn', icon: 'feed' },
  { id: 'hot-end', name: 'Heat & extrude', detail: 'Hot-end · heater · temperature sensor · nozzle', enabledKey: 'heaterOn', icon: 'hotEnd' },
  { id: 'cooling', name: 'Fan cooling', detail: 'Fan-based cooling of the extruded fiber', enabledKey: 'fanOn', icon: 'fan' },
  { id: 'measurement', name: 'Measure', detail: 'Simulated camera observing fiber diameter', icon: 'camera' },
  { id: 'collection', name: 'Collect', detail: 'DC motor driving the take-up spool', enabledKey: 'spoolOn', icon: 'spool' },
]
