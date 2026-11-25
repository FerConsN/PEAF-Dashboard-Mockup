import { SimulationBlock } from './SimulationBlock.js'

export class DCMotor extends SimulationBlock {
  constructor(parameters) {
    super('motor', 'DC motor', {
      inputs: { duty: '%', health: 'factor' }, outputs: { speed: 'rpm', effectiveDuty: '%' },
      initialState: () => ({ speed: 0 }),
    }, parameters)
  }

  steadySpeed(effectiveDuty) {
    const { Km, omega0, uMin } = this.parameters
    return effectiveDuty >= uMin ? omega0 + Km * effectiveDuty : 0
  }

  evaluate(dt, { duty, health }) {
    const effectiveDuty = duty * health
    this.state.speed += (this.steadySpeed(effectiveDuty) - this.state.speed) * dt / this.parameters.tau
    return { speed: this.state.speed, effectiveDuty }
  }
}

export class Spool extends SimulationBlock {
  constructor(parameters) {
    super('spool', 'Take-up spool', {
      inputs: { speed: 'rpm', radius: 'mm' }, outputs: { takeUpSpeed: 'mm/s', radius: 'mm' },
    }, parameters)
  }

  evaluate(_dt, { speed, radius = this.parameters.initialRadius }) {
    return { radius, takeUpSpeed: 2 * Math.PI * radius * speed / (60 * this.parameters.transmissionRatio) }
  }
}

export class Stepper extends SimulationBlock {
  constructor(parameters) {
    super('stepper', 'Feed stepper motor', {
      inputs: { rpm: 'rpm', health: 'factor' }, outputs: { effectiveRPM: 'rpm', feedSpeed: 'mm/s' },
    }, parameters)
  }

  evaluate(_dt, { rpm, health }) {
    const effectiveRPM = rpm * health
    return { effectiveRPM, feedSpeed: effectiveRPM * this.parameters.displacementPerRevolution / 60 }
  }
}

export class DutyActuator extends SimulationBlock {
  constructor(id, name, dutyUnit) {
    super(id, name, { inputs: { duty: dutyUnit, health: 'factor' }, outputs: { effectiveDuty: dutyUnit } })
  }

  evaluate(_dt, { duty, health }) {
    return { effectiveDuty: duty * health }
  }
}
