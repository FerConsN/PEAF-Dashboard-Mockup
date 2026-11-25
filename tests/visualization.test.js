import test from 'node:test'
import assert from 'node:assert/strict'
import { DigitalTwin } from '../src/simulation/engine.js'
import { dashboardSnapshot, deviceCommands, selectProcess } from '../src/simulation/dashboardState.js'
import { defaultSettings, deviceControls } from '../src/simulation/systemDefinition.js'
import { selectVisualization } from '../src/simulation/visualization.js'

function view(twin, status = 'running', settings = defaultSettings) {
  const state = { ...dashboardSnapshot(twin), status, settings }
  const process = selectProcess(state)
  return { process, visual: selectVisualization(state, process) }
}

const allOn = { ...defaultSettings, ...Object.fromEntries(deviceControls.map(({ enabledKey }) => [enabledKey, true])) }

test('animation follows independent feed, fan and spool motion during warm-up', () => {
  const twin = new DigitalTwin({ commands: deviceCommands(allOn) })
  twin.advance(200)
  const { process, visual } = view(twin, 'running', allOn)
  assert.equal(visual.feedMoving, true)
  assert.equal(visual.fanMoving, true)
  assert.equal(visual.spoolMoving, true)
  assert.equal(visual.fiberMoving, false)
  assert.equal(visual.hasFiber, false)
  assert.equal(process.stages.measurement.label, 'Standby')
})

test('paused visualization freezes motion and reset clears fiber without mutating the model', () => {
  const twin = new DigitalTwin({ mode: 'steady', commands: deviceCommands(allOn) })
  twin.advance(60)
  const before = dashboardSnapshot(twin)
  const { visual } = view(twin, 'paused', allOn)
  assert.equal(visual.hasFiber, true)
  assert.equal(visual.reset, false)
  for (const key of ['feedMoving', 'fiberMoving', 'fanMoving', 'spoolMoving']) assert.equal(visual[key], false)
  assert.equal(visual.cameraWidth, view(twin).visual.cameraWidth)
  assert.equal(visual.heatColor, view(twin).visual.heatColor)
  assert.deepEqual(dashboardSnapshot(twin), before)
  twin.reset({ commands: deviceCommands(defaultSettings) })
  const reset = view(twin, 'idle').visual
  assert.equal(reset.reset, true)
  assert.equal(reset.hasFiber, false)
  assert.equal(reset.fiberReveal, 0)
})

test('measured diameter drives camera and fiber width, with a held frame during an invalid interval', () => {
  const lowFeed = new DigitalTwin({ mode: 'steady', commands: { feedRPM: 0.1 } })
  const highFeed = new DigitalTwin({ mode: 'steady', commands: { feedRPM: 0.3 } })
  const thin = view(lowFeed).visual
  const thick = view(highFeed).visual
  assert(thick.fiberWidth > thin.fiberWidth)
  assert(thick.cameraWidth > thin.cameraWidth)
  assert.equal(thick.diameter, highFeed.getSignals().measuredDiameter)
  highFeed.advance(10)
  highFeed.advance(10, { commands: { extruderOn: false } })
  const held = view(highFeed, 'running', { ...allOn, extruderOn: false }).visual
  assert.equal(held.fiberMoving, false)
  assert.equal(held.cameraWidth, thick.cameraWidth)
  assert.equal(highFeed.getSignals().measuredDiameter, null)
})

test('actual spool rpm and effective feed speed drive independent playback rates', () => {
  const baseline = view(new DigitalTwin({ mode: 'steady' })).visual
  const fasterSpool = view(new DigitalTwin({ mode: 'steady', commands: { spoolSpeed: 39 } })).visual
  const slippingFeed = view(new DigitalTwin({ mode: 'steady', faults: [{ id: 'feedSlip', onset: 0 }] })).visual
  assert(fasterSpool.spoolRate > baseline.spoolRate)
  assert.equal(fasterSpool.feedRate, baseline.feedRate)
  assert(slippingFeed.feedRate < baseline.feedRate)
  assert.equal(slippingFeed.spoolRate, baseline.spoolRate)
})
