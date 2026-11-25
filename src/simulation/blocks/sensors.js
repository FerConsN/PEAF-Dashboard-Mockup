import { SimulationBlock } from './SimulationBlock.js'

export class Encoder extends SimulationBlock {
  constructor(parameters) {
    super('encoder', 'Spool encoder', {
      inputs: { speed: 'rpm', health: 'factor', sample: 'boolean' }, outputs: { measuredSpeed: 'rpm', totalCounts: 'counts' },
      initialState: () => ({ totalCounts: 0, windowCounts: 0, windowTime: 0, measuredSpeed: 0 }),
    }, parameters)
  }

  evaluate(dt, { speed, health, sample }) {
    const { countsPerRevolution } = this.parameters
    const increment = speed * countsPerRevolution / 60 * dt * health
    const state = this.state
    state.totalCounts += increment
    state.windowCounts += increment
    state.windowTime += dt
    if (sample && state.windowTime > 0) {
      state.measuredSpeed = 60 * state.windowCounts / (countsPerRevolution * state.windowTime)
      state.windowCounts = 0
      state.windowTime = 0
    }
    return { measuredSpeed: state.measuredSpeed, totalCounts: state.totalCounts }
  }
}

export class Thermistor extends SimulationBlock {
  constructor(parameters) {
    super('thermistor', 'Thermistor', {
      inputs: { temperature: '°C', offset: '°C' }, outputs: { measuredTemperature: '°C' },
      initialState: () => ({ temperature: null }),
    }, parameters)
  }

  evaluate(dt, { temperature, offset }) {
    const filtered = this.state.temperature ?? temperature
    this.state.temperature = filtered + (temperature - filtered) * dt / this.parameters.tau
    return { measuredTemperature: this.state.temperature + offset }
  }
}

export class DiameterSensor extends SimulationBlock {
  constructor(parameters) {
    super('diameterSensor', 'Diameter sensor', {
      inputs: { diameter: 'mm' }, outputs: { measuredDiameter: 'mm' },
      initialState: ({ seed }) => ({ filtered: null, noise: 0, seed: seed >>> 0 }),
    }, parameters)
  }

  evaluate(dt, { diameter }) {
    const { tau, resolution, noiseAmplitude } = this.parameters
    if (diameter === null) {
      this.state.filtered = null
      this.state.noise = 0
      return { measuredDiameter: null }
    }
    const filtered = this.state.filtered ?? diameter
    this.state.filtered = tau ? filtered + (diameter - filtered) * dt / tau : diameter
    if (noiseAmplitude > 0 && dt > 0) {
      this.state.seed = (Math.imul(1664525, this.state.seed) + 1013904223) >>> 0
      this.state.noise = noiseAmplitude * (2 * this.state.seed / 2 ** 32 - 1)
    }
    const noisy = this.state.filtered + this.state.noise
    return { measuredDiameter: Math.max(0, resolution ? Math.round(noisy / resolution) * resolution : noisy) }
  }
}
