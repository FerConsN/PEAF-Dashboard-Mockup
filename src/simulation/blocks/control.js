import { clamp } from '../config.js'
import { SimulationBlock } from './SimulationBlock.js'

export class Sum extends SimulationBlock {
  constructor(id, name, unit) {
    super(id, name, { inputs: { setpoint: unit, measured: unit }, outputs: { error: unit } })
  }

  evaluate(_dt, { setpoint, measured }) {
    return { error: setpoint - measured }
  }
}

export class PID extends SimulationBlock {
  constructor(id, name, errorUnit, parameters) {
    super(id, name, {
      inputs: { error: errorUnit, enabled: 'boolean' }, outputs: { duty: '%' },
      initialState: () => ({ integral: 0, previousError: null, duty: 0 }),
    }, parameters)
  }

  preload(duty, error) {
    const { Kp, Ki } = this.parameters
    this.initialize({ integral: Ki ? (duty - Kp * error) / Ki : 0, previousError: error, duty })
  }

  evaluate(dt, { error, enabled }) {
    if (!enabled) {
      this.state.integral = 0
      this.state.previousError = null
      this.state.duty = 0
    } else if (dt > 0) {
      const { Kp, Ki, Kd, outputMin, outputMax, antiWindup } = this.parameters
      const { integral, previousError } = this.state
      const proportional = Kp * error
      const derivative = previousError === null ? 0 : Kd * (error - previousError) / dt
      const nextIntegral = integral + error * dt
      const candidate = proportional + Ki * nextIntegral + derivative
      const windingUp = (candidate > outputMax && error > 0) || (candidate < outputMin && error < 0)
      this.state.integral = Ki > 0 && !(antiWindup && windingUp) ? nextIntegral : integral
      this.state.previousError = error
      this.state.duty = clamp(candidate, outputMin, outputMax)
    }
    return { duty: this.state.duty }
  }
}
