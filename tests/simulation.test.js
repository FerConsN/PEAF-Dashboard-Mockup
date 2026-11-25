import test from 'node:test'
import assert from 'node:assert/strict'
import { DigitalTwin, MAX_DIAMETER_SAMPLES } from '../src/simulation/engine.js'
import { changeDeviceSetting, dashboardSnapshot, defaultFaultSchedule, deviceCommands } from '../src/simulation/dashboardState.js'
import { defaultSettings } from '../src/simulation/systemDefinition.js'

function near(actual, expected, tolerance = 1e-8) {
  assert(Math.abs(actual - expected) < tolerance, `Expected ${actual} within ${tolerance} of ${expected}`)
}

function run(twin, seconds, options) {
  twin.advance(Math.round(seconds / twin.config.simulation.plantDt), options)
  return twin.getSignals()
}

function faulty(id) {
  return new DigitalTwin({ mode: 'steady', faults: [{ id, onset: 5 }] })
}

test('cold start, PID sample-and-hold and logging use separate integer schedules', () => {
  const twin = new DigitalTwin()
  const cold = twin.getSignals()
  assert.equal(cold.time, 0)
  assert.equal(cold.temperatureActual, 25)
  assert.equal(cold.temperatureMeasured, 25)
  assert.equal(cold.spoolSpeedMeasured, 0)
  assert.equal(cold.feedRPMCommanded, 0.2)
  assert.equal(cold.measuredDiameter, null)
  assert.equal(run(twin, 0.69).spoolDutyCommanded, 0)
  const firstUpdate = run(twin, 0.01)
  assert.equal(firstUpdate.spoolSpeedActual, 0)
  assert(firstUpdate.spoolDutyCommanded > 0 && firstUpdate.heaterDutyCommanded > 0)
  const held = run(twin, 0.69)
  assert.equal(held.spoolDutyCommanded, firstUpdate.spoolDutyCommanded)
  assert.equal(held.heaterDutyCommanded, firstUpdate.heaterDutyCommanded)
  assert(held.spoolSpeedActual > 0 && held.temperatureActual > 25)
  assert.equal(held.spoolSpeedMeasured, 0)
  const nextUpdate = run(twin, 0.01)
  assert(nextUpdate.spoolSpeedMeasured > 0)
  assert.notEqual(nextUpdate.spoolDutyCommanded, held.spoolDutyCommanded)
  assert.deepEqual(twin.history.map(({ time }) => time), Array.from({ length: 15 }, (_, index) => index / 10))
})

test('steady initialization preloads both loops, drawing and measurements', () => {
  const twin = new DigitalTwin({ mode: 'steady' })
  const steady = twin.getSignals()
  near(steady.spoolDutyCommanded, 27.07317073)
  near(steady.heaterDutyCommanded, 11.25425532)
  near(steady.spoolSpeedActual, 30)
  near(steady.temperatureActual, 96)
  near(steady.spoolSpeedMeasured, 30)
  near(steady.temperatureMeasured, 96)
  assert(steady.diameterValid)
  near(steady.measuredDiameter, steady.targetDiameter)
  const later = run(twin, 120)
  for (const key of ['spoolDutyCommanded', 'heaterDutyCommanded', 'spoolSpeedMeasured', 'temperatureMeasured', 'measuredDiameter']) near(later[key], steady[key])
  const unreachable = new DigitalTwin({ mode: 'steady', commands: { spoolSpeed: 100, temperature: 0 } }).getSignals()
  near(unreachable.spoolSpeedActual, 59.9)
  near(unreachable.temperatureActual, 25)
})

test('cold-start diameter first becomes valid after the modeled melt threshold with take-up', () => {
  const twin = new DigitalTwin()
  run(twin, 200)
  const index = twin.history.findIndex(({ diameterValid }) => diameterValid)
  assert(index > 0)
  assert(twin.history[index - 1].temperatureActual <= 60)
  assert(twin.history[index].temperatureActual > 60)
  assert(twin.history[index].takeUpSpeed > 1)
  assert(twin.history[index].volumetricFlow > 0)
  assert.equal(twin.getSignals().meltingEfficiency, 1)
})

test('bearing wear derates duty immediately and the speed loop compensates', () => {
  const twin = faulty('bearingWear')
  const healthy = twin.getSignals()
  const onset = run(twin, 5)
  near(onset.spoolDutyEffective, healthy.spoolDutyCommanded * 0.65)
  near(onset.spoolSpeedActual, healthy.spoolSpeedActual)
  const dip = run(twin, 2)
  assert(dip.spoolSpeedActual < 30 && dip.spoolDutyCommanded > healthy.spoolDutyCommanded)
  const recovered = run(twin, 100)
  near(recovered.spoolSpeedMeasured, 30, 0.001)
  assert(recovered.spoolDutyCommanded > healthy.spoolDutyCommanded)
  assert.equal(recovered.spoolSpeedSetpoint, 30)
  assert.equal(recovered.heaterDutyCommanded, healthy.heaterDutyCommanded)
  const removed = run(twin, 78)
  near(removed.spoolDutyEffective, removed.spoolDutyCommanded)
  assert.deepEqual(twin.faults.events.map(({ type, time }) => [type, time]), [['applied', 5], ['removed', 185]])
})

test('missed encoder counts make actual speed rise independently of measured speed', () => {
  const twin = faulty('encoderMissed')
  const healthy = twin.getSignals()
  const transient = run(twin, 7)
  assert(transient.spoolSpeedMeasured < 30 && transient.spoolDutyCommanded > healthy.spoolDutyCommanded)
  const compensated = run(twin, 100)
  near(compensated.spoolSpeedMeasured, 30, 0.001)
  near(compensated.spoolSpeedActual, 37.5, 0.001)
  assert(compensated.measuredDiameter < healthy.measuredDiameter)
})

test('heater degradation lowers actual temperature while commanded duty rises', () => {
  const twin = faulty('heaterDegraded')
  const healthy = twin.getSignals()
  const onset = run(twin, 5)
  near(onset.heaterDutyEffective, healthy.heaterDutyCommanded * 0.6)
  near(onset.temperatureActual, healthy.temperatureActual)
  const fault = run(twin, 60)
  assert(fault.temperatureActual < 96 && fault.heaterDutyCommanded > healthy.heaterDutyCommanded)
  near(fault.spoolSpeedMeasured, healthy.spoolSpeedMeasured)
  const removed = run(twin, 120)
  near(removed.heaterDutyEffective, removed.heaterDutyCommanded)
  assert(run(twin, 10).temperatureActual > removed.temperatureActual)
})

test('thermistor drift is an immediate sensor-only bias that reduces heater duty', () => {
  const twin = faulty('thermistorDrift')
  const healthy = twin.getSignals()
  const onset = run(twin, 5)
  near(onset.temperatureActual, 96)
  near(onset.temperatureMeasured, 104)
  const later = run(twin, 60)
  assert(later.temperatureActual < 96 && later.heaterDutyCommanded < healthy.heaterDutyCommanded)
  near(later.temperatureMeasured - twin.blocks.thermistor.state.temperature, 8)
  const restored = run(twin, 120)
  near(restored.temperatureMeasured, twin.blocks.thermistor.state.temperature)
})

test('feed and fan faults change diameter with no direct influence on either loop', () => {
  const clean = new DigitalTwin({ mode: 'steady' })
  const feed = faulty('feedSlip')
  const fan = faulty('fanDegraded')
  const baseline = run(clean, 120)
  const slip = run(feed, 120)
  const degraded = run(fan, 120)
  near(slip.feedRPMEffective, baseline.feedRPMCommanded * 0.7)
  near(slip.volumetricFlow, baseline.volumetricFlow * 0.7)
  assert(slip.measuredDiameter < baseline.measuredDiameter)
  near(degraded.fanDutyEffective, baseline.fanDutyCommanded * 0.3)
  near(degraded.volumetricFlow, baseline.volumetricFlow)
  assert(degraded.measuredDiameter > baseline.measuredDiameter)
  for (const response of [slip, degraded]) {
    for (const key of ['temperatureActual', 'heaterDutyCommanded', 'spoolDutyCommanded', 'spoolSpeedActual']) assert.equal(response[key], baseline[key])
  }
})

test('faults overlap independently, restore at decimal boundaries and validate schedules', () => {
  const faults = [{ id: 'fanDegraded', onset: 0.1, duration: 0.2 }, { id: 'feedSlip', onset: 0.15, duration: 0.05 }]
  const twin = new DigitalTwin({ mode: 'steady', faults })
  assert.deepEqual(run(twin, 0.14).activeFaults, ['fanDegraded'])
  assert.deepEqual(run(twin, 0.01).activeFaults, ['fanDegraded', 'feedSlip'])
  assert.deepEqual(run(twin, 0.05).activeFaults, ['fanDegraded'])
  assert.deepEqual(run(twin, 0.10).activeFaults, [])
  assert.deepEqual(twin.faults.events.map(({ time }) => time), [0.1, 0.15, 0.2, 0.3])
  for (const schedule of [[{ id: 'unknown' }], [{ id: 'feedSlip', duration: 0 }], [{ id: 'feedSlip', magnitude: 1.2 }]]) {
    assert.throws(() => new DigitalTwin({ faults: schedule }), RangeError)
  }
})

test('live schedule edits are applied at the next engine boundary', () => {
  const twin = new DigitalTwin({ mode: 'steady' })
  run(twin, 2)
  near(run(twin, 0, { faults: [{ id: 'feedSlip', onset: 1 }] }).feedRPMEffective, 0.14)
  near(run(twin, 0, { faults: [{ id: 'feedSlip', onset: 1, magnitude: 0 }] }).feedRPMEffective, 0)
  near(run(twin, 0, { faults: [] }).feedRPMEffective, 0.2)
  assert.deepEqual(twin.faults.events.map(({ type, time }) => [type, time]), [['applied', 2], ['changed', 2], ['removed', 2]])
})

test('invalid diameter logs gaps and preserves the last valid observation across stops', () => {
  const twin = new DigitalTwin({ mode: 'steady', parameters: { simulation: { historyLimit: 120 } } })
  run(twin, 12)
  assert.equal(twin.history.length, 120)
  near(twin.history[0].time, 0.1)
  assert.equal(twin.diameterSamples.length, MAX_DIAMETER_SAMPLES)
  const lastSample = twin.diameterSamples.at(-1)
  const stopped = run(twin, 1, { commands: { extruderOn: false } })
  assert.equal(stopped.diameterValid, false)
  assert.equal(stopped.measuredDiameter, null)
  assert.equal(twin.history.at(-1).fiberDiameter, null)
  assert.strictEqual(twin.diameterSamples.at(-1), lastSample)
  assert(run(twin, 0.1, { commands: { extruderOn: true } }).diameterValid)
  const timeline = dashboardSnapshot(twin).diameterTimeline
  assert(timeline.some(({ time }) => time <= 12))
  assert(timeline.every(({ time }) => time <= 12 || time >= 13.1))
  assert.equal(timeline.at(-1).time, 13.1)
  const noSpool = new DigitalTwin({ mode: 'steady', commands: { spoolOn: false } }).getSignals()
  assert(noSpool.volumetricFlow > 0)
  assert.equal(noSpool.measuredDiameter, null)
})

test('diameter timeline keeps early fault response after the rolling history expires', () => {
  const twin = new DigitalTwin({ mode: 'steady', faults: [{ id: 'feedSlip', onset: 10, duration: 80 }] })
  run(twin, 400)
  const { diameterTimeline, history, samples } = dashboardSnapshot(twin)
  assert.equal(history[0].time, 40)
  assert.equal(diameterTimeline[0].time, 0)
  assert.equal(diameterTimeline.at(-1).time, 400)
  assert(diameterTimeline.length <= 66)
  assert(diameterTimeline.some(({ time, diameter }) => time > 10 && time < 40 && diameter < 0.204))
  assert.deepEqual(diameterTimeline.at(-1), samples.at(-1))
  twin.reset()
  assert.deepEqual(dashboardSnapshot(twin).diameterTimeline, [])
})

test('batched advancement is deterministic and reset restores a fresh cold session', () => {
  const commands = deviceCommands(defaultSettings)
  const a = new DigitalTwin({ commands, faults: [{ id: 'thermistorDrift', onset: 0.3 }] })
  const b = new DigitalTwin({ commands, faults: [{ id: 'thermistorDrift', onset: 0.3 }] })
  a.advance(3213)
  for (const steps of [1, 73, 200, 2939]) b.advance(steps)
  assert.deepEqual(dashboardSnapshot(a), dashboardSnapshot(b))
  a.reset({ commands })
  assert.deepEqual(dashboardSnapshot(a), dashboardSnapshot(new DigitalTwin({ commands })))
  assert.throws(() => a.advance(-1), RangeError)
})

test('run duration caps advancement on the plant grid without changing controller or log periods', () => {
  const twin = new DigitalTwin({ duration: 1.235 })
  assert.equal(twin.advance(1000), 124)
  assert.equal(twin.getSignals().time, 1.24)
  assert.equal(twin.history.at(-1).time, 1.2)
  assert.equal(twin.completed, true)
  assert.equal(twin.advance(100), 0)
  assert.equal(twin.advance(100, { duration: 2 }), 76)
  assert.equal(twin.getSignals().time, 2)
  assert.equal(twin.advance(1, { duration: null }), 1)
  assert.equal(twin.completed, false)
  assert.throws(() => twin.advance(0, { duration: 0 }), RangeError)
})

test('settings and parameter overrides preserve units and reject missing or invalid constants', () => {
  const settings = changeDeviceSetting(defaultSettings, 'feedRPM', 0.277)
  assert.equal(settings.feedRPM, 0.28)
  assert.equal(deviceCommands(settings).fanDuty, 0.3)
  assert.equal(changeDeviceSetting(settings, 'temperature', 400).temperature, 300)
  assert.strictEqual(changeDeviceSetting(settings, 'fanOn', 'yes'), settings)
  const fault = defaultFaultSchedule().find(({ id }) => id === 'thermistorDrift')
  assert.deepEqual(fault, { id: 'thermistorDrift', enabled: false, onset: 120, duration: 180, magnitude: 8 })
  assert.throws(() => new DigitalTwin({ parameters: { spool: { initialRadius: null } } }), TypeError)
  assert.throws(() => new DigitalTwin({ parameters: { simulation: { controllerDt: 0.705 } } }), RangeError)
  assert.throws(() => new DigitalTwin({ parameters: { faults: { feedSlip: 2 } } }), RangeError)
})
