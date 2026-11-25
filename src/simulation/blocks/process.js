import { clamp } from '../config.js'
import { SimulationBlock } from './SimulationBlock.js'

export class HotEnd extends SimulationBlock {
  constructor(parameters) {
    super('hotEnd', 'Hot-end thermal mass', {
      inputs: { effectiveHeaterDuty: '%', ambientTemperature: '°C' }, outputs: { temperature: '°C' },
      initialState: ({ ambientTemperature }) => ({ temperature: ambientTemperature }),
    }, parameters)
  }

  evaluate(dt, { effectiveHeaterDuty, ambientTemperature = this.parameters.ambientTemperature }) {
    const { K2, K3 } = this.parameters
    this.state.temperature += (K2 * effectiveHeaterDuty - K3 * (this.state.temperature - ambientTemperature)) * dt
    return { temperature: this.state.temperature }
  }
}

export class Nozzle extends SimulationBlock {
  constructor(parameters) {
    super('nozzle', 'Nozzle flow', {
      inputs: { temperature: '°C', feedSpeed: 'mm/s' }, outputs: { volumetricFlow: 'mm³/s', meltingEfficiency: 'factor' },
    }, parameters)
  }

  evaluate(_dt, { temperature, feedSpeed }) {
    const { Tmelt, Tok, preformDiameter, kQ } = this.parameters
    const meltingEfficiency = clamp((temperature - Tmelt) / (Tok - Tmelt), 0, 1)
    return { meltingEfficiency, volumetricFlow: kQ * Math.PI / 4 * preformDiameter ** 2 * feedSpeed * meltingEfficiency }
  }
}

export class FiberDrawing extends SimulationBlock {
  constructor(parameters) {
    super('fiberDrawing', 'Fiber drawing', {
      inputs: { volumetricFlow: 'mm³/s', takeUpSpeed: 'mm/s', temperature: '°C', effectiveFanDuty: 'fraction' },
      outputs: { fiberDiameter: 'mm', targetDiameter: 'mm', correctionFactor: 'factor', diameterValid: 'boolean' },
      initialState: () => ({ diameter: null }),
    }, parameters)
  }

  evaluate(dt, { volumetricFlow, takeUpSpeed, temperature, effectiveFanDuty }) {
    const { cT, cFan, referenceTemperature, referenceFanDuty, minTakeUpSpeed, tau } = this.parameters
    const correctionFactor = 1 + cT * (temperature - referenceTemperature) + cFan * (effectiveFanDuty - referenceFanDuty)
    const canDraw = takeUpSpeed >= minTakeUpSpeed && volumetricFlow > 0 && correctionFactor > 0
    const target = canDraw ? Math.sqrt(4 * volumetricFlow / (Math.PI * takeUpSpeed)) * correctionFactor : null
    if (target === null || !Number.isFinite(target)) {
      return { fiberDiameter: null, targetDiameter: null, correctionFactor, diameterValid: false }
    }
    const diameter = this.state.diameter ?? target
    this.state.diameter = diameter + (target - diameter) * dt / tau
    return { fiberDiameter: this.state.diameter, targetDiameter: target, correctionFactor, diameterValid: true }
  }
}
