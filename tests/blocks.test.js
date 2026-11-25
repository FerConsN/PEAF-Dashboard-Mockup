import test from 'node:test'
import assert from 'node:assert/strict'
import { config } from '../src/simulation/config.js'
import { DCMotor, Spool, Stepper } from '../src/simulation/blocks/actuators.js'
import { Sum, PID } from '../src/simulation/blocks/control.js'
import { HotEnd, Nozzle, FiberDrawing } from '../src/simulation/blocks/process.js'
import { DiameterSensor, Encoder, Thermistor } from '../src/simulation/blocks/sensors.js'

function near(actual, expected, tolerance = 1e-8) {
  assert(Math.abs(actual - expected) < tolerance, `Expected ${actual} within ${tolerance} of ${expected}`)
}

test('motor respects the dead zone, duty derating, plateaus and time constant', () => {
  const motor = new DCMotor(config.motor)
  for (const [duty, steadySpeed] of [[10, 0], [15, 25.05], [30, 31.20], [75, 49.65], [100, 59.90]]) {
    motor.reset()
    for (let i = 0; i < 2000; i++) motor.update(0.01, { duty, health: 1 })
    near(motor.outputs.speed, steadySpeed)
  }
  motor.reset()
  for (let i = 0; i < 40; i++) motor.update(0.01, { duty: 60, health: 0.5 })
  near(motor.outputs.effectiveDuty, 30)
  near(motor.outputs.speed, 31.2 * (1 - Math.exp(-1)), 0.15)
})

test('spool geometry and stepper travel convert rpm to mm/s', () => {
  const spool = new Spool({ initialRadius: 25, transmissionRatio: 2 })
  near(spool.update(0, { speed: 30 }).takeUpSpeed, 25 * Math.PI / 2)
  near(spool.update(0, { speed: 30, radius: 30 }).takeUpSpeed, 15 * Math.PI)
  const stepper = new Stepper(config.stepper)
  near(stepper.update(0, { rpm: 0.2, health: 0.7 }).feedSpeed, 0.14)
})

test('hot-end 25% duty approaches the predicted temperature and cools toward ambient', () => {
  const thermal = new HotEnd(config.thermal)
  const equilibrium = 25 + 0.00940 * 25 / 0.00149
  for (let i = 0; i < 671; i++) thermal.update(1, { effectiveHeaterDuty: 25 })
  near(thermal.outputs.temperature, 25 + (equilibrium - 25) * (1 - Math.exp(-1)), 0.1)
  for (let i = 0; i < 10000; i++) thermal.update(1, { effectiveHeaterDuty: 25 })
  near(thermal.outputs.temperature, 182.72, 0.01)
  assert(thermal.update(1, { effectiveHeaterDuty: 0 }).temperature < equilibrium - 0.2)
})

test('nozzle uses melt thresholds, linear partial melt and preform cross-section', () => {
  const nozzle = new Nozzle(config.nozzle)
  for (const [temperature, expected] of [[50, 0], [60, 0], [67, 0.5], [74, 1], [96, 1]]) {
    near(nozzle.update(0, { temperature, feedSpeed: 0.1 }).meltingEfficiency, expected)
    near(nozzle.outputs.volumetricFlow, 1.50089589 * expected)
  }
})

test('drawing obeys the flow equation and 25 s lag and marks invalid take-up or flow', () => {
  const draw = new FiberDrawing(config.diameter)
  const inputs = { volumetricFlow: 1, takeUpSpeed: 20, temperature: 96, effectiveFanDuty: 0.3 }
  draw.initialize({ diameter: 0 })
  for (let i = 0; i < 2500; i++) draw.update(0.01, inputs)
  near(draw.outputs.targetDiameter, 0.252313, 1e-6)
  near(draw.outputs.fiberDiameter, draw.outputs.targetDiameter * (1 - Math.exp(-1)), 0.00003)
  const held = draw.state.diameter
  for (const changes of [{ takeUpSpeed: 0 }, { takeUpSpeed: -1 }, { takeUpSpeed: 0.01 }, { volumetricFlow: 0 }, { temperature: -900 }]) {
    const output = draw.update(0.01, { ...inputs, ...changes })
    assert.equal(output.diameterValid, false)
    assert.equal(output.fiberDiameter, null)
    assert.equal(output.targetDiameter, null)
    assert.equal(draw.state.diameter, held)
  }
  near(draw.update(0, { ...inputs, temperature: 100, effectiveFanDuty: 0.09 }).correctionFactor, 1.03177)
})

test('Euler motor, thermal and drawing steps converge toward their analytic solutions', () => {
  const motor = new DCMotor(config.motor)
  const thermal = new HotEnd(config.thermal)
  const draw = new FiberDrawing(config.diameter)
  const duration = 6
  const expected = [
    31.2 * (1 - Math.exp(-duration / 0.4)),
    25 + 0.0094 * 25 / 0.00149 * (1 - Math.exp(-0.00149 * duration)),
    Math.sqrt(4 / (20 * Math.PI)) * (1 - Math.exp(-duration / 25)),
  ]
  const errorsAt = (dt) => {
    motor.reset()
    thermal.reset()
    draw.reset({ diameter: 0 })
    for (let step = 0; step < Math.round(duration / dt); step++) {
      motor.update(dt, { duty: 30, health: 1 })
      thermal.update(dt, { effectiveHeaterDuty: 25 })
      draw.update(dt, { volumetricFlow: 1, takeUpSpeed: 20, temperature: 96, effectiveFanDuty: 0.3 })
    }
    return [motor.outputs.speed, thermal.outputs.temperature, draw.outputs.fiberDiameter]
      .map((value, index) => Math.abs(value - expected[index]))
  }
  const coarseErrors = errorsAt(0.01)
  const fineErrors = errorsAt(0.005)
  fineErrors.forEach((error, index) => assert(error / coarseErrors[index] < 0.6))
})

test('PID has discrete integration, configurable saturation and conditional anti-windup', () => {
  const sum = new Sum('sum', 'Sum', 'rpm')
  assert.equal(sum.update(0, { setpoint: 30, measured: 27 }).error, 3)
  const pid = new PID('pid', 'PID', 'rpm', { Kp: 0.5, Ki: 1, Kd: 0.05, outputMin: 0, outputMax: 10, antiWindup: true })
  near(pid.update(0.7, { error: 3, enabled: true }).duty, 3.6)
  near(pid.update(0, { error: 50, enabled: true }).duty, 3.6)
  assert.equal(pid.update(0.7, { error: 50, enabled: true }).duty, 10)
  near(pid.state.integral, 2.1)
  near(pid.update(0.7, { error: 3, enabled: true }).duty, 5.7 - 47 * 0.05 / 0.7)
  assert.equal(pid.update(0, { error: 3, enabled: false }).duty, 0)
  assert.equal(pid.state.integral, 0)
  pid.parameters.antiWindup = false
  pid.update(0.7, { error: 50, enabled: true })
  assert.equal(pid.state.integral, 35)
})

test('encoder integrates fractional missed counts and samples on demand', () => {
  const encoder = new Encoder(config.encoder)
  for (let i = 0; i < 70; i++) encoder.update(0.01, { speed: 30, health: 0.8, sample: i === 69 })
  near(encoder.outputs.totalCounts, 30 / 60 * 4704 * 0.7 * 0.8)
  near(encoder.outputs.measuredSpeed, 24)
  encoder.update(0.01, { speed: 30, health: 1, sample: false })
  near(encoder.outputs.measuredSpeed, 24)
})

test('thermistor separates offset from filter state and resets on initialization', () => {
  const thermistor = new Thermistor({ tau: 1 })
  thermistor.update(0, { temperature: 25, offset: 0 })
  near(thermistor.update(0.5, { temperature: 45, offset: 8 }).measuredTemperature, 43)
  near(thermistor.update(0, { temperature: 45, offset: 0 }).measuredTemperature, 35)
  thermistor.reset()
  near(thermistor.update(0, { temperature: 96, offset: 0 }).measuredTemperature, 96)
})

test('diameter sensor is ideal by default and supports filtering, resolution and repeatable noise', () => {
  const ideal = new DiameterSensor(config.diameterSensor)
  near(ideal.update(0.01, { diameter: 0.241 }).measuredDiameter, 0.241)
  assert.equal(ideal.update(0.01, { diameter: null }).measuredDiameter, null)
  const sensor = new DiameterSensor({ tau: 1, resolution: 0.1, noiseAmplitude: 0.01, seed: 12 })
  near(sensor.update(0.1, { diameter: 1 }).measuredDiameter, 1)
  near(sensor.update(0.5, { diameter: 2 }).measuredDiameter, 1.5)
  const state = structuredClone(sensor.state)
  sensor.reset()
  sensor.update(0.1, { diameter: 1 })
  sensor.update(0.5, { diameter: 2 })
  assert.deepEqual(sensor.state, state)
})
