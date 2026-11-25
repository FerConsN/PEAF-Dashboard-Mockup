import { clamp, intervalSteps, resolveConfig } from './config.js'
import { PID, Sum } from './blocks/control.js'
import { DCMotor, DutyActuator, Spool, Stepper } from './blocks/actuators.js'
import { HotEnd, Nozzle, FiberDrawing } from './blocks/process.js'
import { Encoder, Thermistor, DiameterSensor } from './blocks/sensors.js'
import { FaultManager } from './faults/FaultManager.js'

export const MAX_DIAMETER_SAMPLES = 100

export class DigitalTwin {
  constructor({ parameters, ...initial } = {}) {
    this.config = resolveConfig(parameters)
    const config = this.config
    const { plantDt, controllerDt, loggingDt } = config.simulation
    this.controllerSteps = intervalSteps(controllerDt, plantDt)
    this.loggingSteps = intervalSteps(loggingDt, plantDt)
    const blocks = [
      new Sum('speedSum', 'Spool speed error', 'rpm'),
      new PID('speedPID', 'Spool speed PID', 'rpm', config.speedPID),
      new DCMotor(config.motor),
      new Spool(config.spool),
      new Encoder(config.encoder),
      new Sum('temperatureSum', 'Temperature error', '°C'),
      new PID('temperaturePID', 'Temperature PID', '°C', config.temperaturePID),
      new DutyActuator('heater', 'Heater', '%'),
      new HotEnd(config.thermal),
      new Thermistor(config.thermistor),
      new Stepper(config.stepper),
      new DutyActuator('fan', 'Cooling fan', 'fraction'),
      new Nozzle(config.nozzle),
      new FiberDrawing(config.diameter),
      new DiameterSensor(config.diameterSensor),
    ]
    this.blocks = Object.fromEntries(blocks.map((block) => [block.id, block]))
    this.faults = new FaultManager(config.faults)
    this.reset(initial)
  }

  reset({ mode = 'cold', commands = {}, faults = [], duration = null } = {}) {
    if (mode !== 'cold' && mode !== 'steady') throw new RangeError('Unknown initialization mode.')
    this.stepCount = 0
    this.time = 0
    this.setDuration(duration)
    this.history = []
    this.diameterSamples = []
    this.diameterLog = []
    this.commands = { ...this.config.setpoints, spoolOn: true, heaterOn: true, extruderOn: true, fanOn: true }
    this.setCommands(commands)
    this.faults.reset()
    for (const block of Object.values(this.blocks)) block.reset()
    if (mode === 'steady') this.initializeEquilibrium()
    this.refreshBoundary()
    this.faults.setSchedule(faults)
    this.refreshBoundary()
  }

  setDuration(duration) {
    if (duration === null) {
      this.endStep = Infinity
      return
    }
    const endStep = Math.ceil(Number((duration / this.config.simulation.plantDt).toPrecision(15)))
    if (!Number.isFinite(duration) || !Number.isSafeInteger(endStep) || endStep < 1) {
      throw new RangeError('Run duration must be positive and within the simulation clock range.')
    }
    this.endStep = endStep
  }

  get completed() {
    return this.stepCount >= this.endStep
  }

  initializeEquilibrium() {
    const { motor, encoder, speedPID, temperaturePID, hotEnd, thermistor } = this.blocks
    const { spoolOn, spoolSpeed, heaterOn, temperature } = this.commands
    const { omega0, Km, uMin } = motor.parameters
    const { K2, K3, ambientTemperature } = hotEnd.parameters
    const requestedMotorDuty = (spoolSpeed - omega0) / Km
    const motorDuty = spoolOn && spoolSpeed > 0 && spoolSpeed >= motor.steadySpeed(uMin)
      ? clamp(Math.max(requestedMotorDuty, uMin), speedPID.parameters.outputMin, speedPID.parameters.outputMax) : 0
    const heaterDuty = heaterOn
      ? clamp(K3 * (temperature - ambientTemperature) / K2, temperaturePID.parameters.outputMin, temperaturePID.parameters.outputMax) : 0
    const actualSpeed = motorDuty > 0 ? motor.steadySpeed(motorDuty) : 0
    const actualTemperature = ambientTemperature + K2 * heaterDuty / K3
    motor.initialize({ speed: actualSpeed })
    encoder.initialize({ measuredSpeed: actualSpeed })
    speedPID.preload(motorDuty, spoolSpeed - actualSpeed)
    hotEnd.initialize({ temperature: actualTemperature })
    thermistor.initialize({ temperature: actualTemperature })
    temperaturePID.preload(heaterDuty, temperature - actualTemperature)
  }

  setCommands(changes) {
    const commands = { ...this.commands, ...changes }
    const { spoolSpeed, temperature, feedRPM, fanDuty, spoolOn, heaterOn, extruderOn, fanOn } = commands
    if (![spoolSpeed, temperature, feedRPM, fanDuty].every(Number.isFinite)
      || spoolSpeed < 0 || feedRPM < 0 || fanDuty < 0 || fanDuty > 1
      || ![spoolOn, heaterOn, extruderOn, fanOn].every((value) => typeof value === 'boolean')) {
      throw new RangeError('Invalid simulation commands.')
    }
    this.commands = commands
  }

  // Prepare the signals at a time boundary for the following plant interval.
  refreshBoundary(controllerDt = 0, sensorDt = 0) {
    const b = this.blocks
    const c = this.commands
    const health = this.faults.evaluate(this.time)
    const { measuredSpeed } = b.encoder.update(0, { speed: b.motor.state.speed, health: health.encoderHealth, sample: false })
    const temperature = b.hotEnd.state.temperature
    const { measuredTemperature } = b.thermistor.update(0, { temperature, offset: health.thermistorOffset })
    const speedError = b.speedSum.update(0, { setpoint: c.spoolSpeed, measured: measuredSpeed }).error
    const temperatureError = b.temperatureSum.update(0, { setpoint: c.temperature, measured: measuredTemperature }).error
    const spoolDuty = b.speedPID.update(controllerDt, { error: speedError, enabled: c.spoolOn && c.spoolSpeed > 0 }).duty
    const heaterDuty = b.temperaturePID.update(controllerDt, { error: temperatureError, enabled: c.heaterOn }).duty
    const { speed } = b.motor.update(0, { duty: spoolDuty, health: health.driveHealth })
    const { takeUpSpeed } = b.spool.update(0, { speed, radius: this.config.spool.initialRadius })
    const { effectiveDuty: effectiveHeaterDuty } = b.heater.update(0, { duty: heaterDuty, health: health.heaterHealth })
    b.hotEnd.update(0, { effectiveHeaterDuty, ambientTemperature: this.config.thermal.ambientTemperature })
    const { feedSpeed } = b.stepper.update(0, { rpm: c.extruderOn ? c.feedRPM : 0, health: health.feedHealth })
    const { effectiveDuty: effectiveFanDuty } = b.fan.update(0, { duty: c.fanOn ? c.fanDuty : 0, health: health.fanHealth })
    const { volumetricFlow } = b.nozzle.update(0, { temperature, feedSpeed })
    const { fiberDiameter } = b.fiberDrawing.update(0, { volumetricFlow, takeUpSpeed, temperature, effectiveFanDuty })
    b.diameterSensor.update(sensorDt, { diameter: fiberDiameter })
  }

  advance(steps, { commands, faults, duration } = {}) {
    if (!Number.isSafeInteger(steps) || steps < 0) throw new RangeError('Expected a nonnegative integer plant step count.')
    if (duration !== undefined) this.setDuration(duration)
    if (commands) this.setCommands(commands)
    if (faults) this.faults.setSchedule(faults)
    if (commands || faults) this.refreshBoundary()
    const stepsToRun = Math.min(steps, Math.max(0, this.endStep - this.stepCount))
    if (stepsToRun > 0 && this.history.length === 0) this.record()

    const { plantDt, controllerDt } = this.config.simulation
    const b = this.blocks
    for (let index = 0; index < stepsToRun; index++) {
      this.stepCount++
      const controllerTick = this.stepCount % this.controllerSteps === 0
      b.encoder.update(plantDt, { ...b.encoder.inputs, sample: controllerTick })
      b.motor.update(plantDt)
      const { temperature } = b.hotEnd.update(plantDt)
      b.thermistor.update(plantDt, { ...b.thermistor.inputs, temperature })
      b.fiberDrawing.update(plantDt)
      this.time = Number((this.stepCount * plantDt).toPrecision(15))
      this.refreshBoundary(controllerTick ? controllerDt : 0, plantDt)
      if (this.stepCount % this.loggingSteps === 0) this.record()
    }
    return stepsToRun
  }

  record() {
    const signals = this.getSignals()
    this.history.push(signals)
    if (this.history.length > this.config.simulation.historyLimit) this.history.shift()
    // The sample index encodes time from zero at the fixed logging interval.
    this.diameterLog.push(signals.measuredDiameter)
    if (!signals.diameterValid) return
    this.diameterSamples.push({ time: signals.time, diameter: signals.measuredDiameter })
    if (this.diameterSamples.length > MAX_DIAMETER_SAMPLES) this.diameterSamples.shift()
  }

  getSignals() {
    const b = this.blocks
    return {
      time: this.time,
      spoolSpeedSetpoint: this.commands.spoolSpeed,
      spoolSpeedActual: b.motor.outputs.speed,
      spoolSpeedMeasured: b.encoder.outputs.measuredSpeed,
      spoolDutyCommanded: b.speedPID.outputs.duty,
      spoolDutyEffective: b.motor.outputs.effectiveDuty,
      temperatureSetpoint: this.commands.temperature,
      temperatureActual: b.hotEnd.outputs.temperature,
      temperatureMeasured: b.thermistor.outputs.measuredTemperature,
      heaterDutyCommanded: b.temperaturePID.outputs.duty,
      heaterDutyEffective: b.heater.outputs.effectiveDuty,
      feedRPMCommanded: b.stepper.inputs.rpm,
      feedRPMEffective: b.stepper.outputs.effectiveRPM,
      feedSpeed: b.stepper.outputs.feedSpeed,
      fanDutyCommanded: b.fan.inputs.duty,
      fanDutyEffective: b.fan.outputs.effectiveDuty,
      spoolRadius: b.spool.outputs.radius,
      takeUpSpeed: b.spool.outputs.takeUpSpeed,
      encoderCounts: b.encoder.outputs.totalCounts,
      ...b.nozzle.outputs,
      ...b.fiberDrawing.outputs,
      measuredDiameter: b.diameterSensor.outputs.measuredDiameter,
      activeFaults: [...this.faults.active.keys()],
    }
  }
}
