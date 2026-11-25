import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeDiameterTimeline } from '../src/simulation/diameterTimeline.js'

test('short diameter timelines keep every valid sample at its logging time', () => {
  assert.deepEqual(summarizeDiameterTimeline([null, null], 0.1), [])
  assert.deepEqual(summarizeDiameterTimeline([null, 0.22, null, 0.24], 0.1), [
    { time: 0.1, diameter: 0.22 },
    { time: 0.3, diameter: 0.24 },
  ])
})

test('long diameter timelines retain brief extrema, gaps and endpoints', () => {
  const measurements = Array(1001).fill(0.22)
  measurements[179] = 0.33
  measurements[180] = 0.12
  measurements.fill(null, 300, 450)
  measurements.fill(null, 991)
  const timeline = summarizeDiameterTimeline(measurements, 0.1)

  assert(timeline.length <= 66)
  assert.deepEqual(timeline[0], { time: 0, diameter: 0.22 })
  assert.deepEqual(timeline.at(-1), { time: 99, diameter: 0.22 })
  assert(timeline.some(({ time, diameter }) => time === 17.9 && diameter === 0.33))
  assert(timeline.some(({ time, diameter }) => time === 18 && diameter === 0.12))
  assert(timeline.every(({ time }) => time < 30 || time >= 45))
  assert(timeline.every(({ time }, index) => index === 0 || time > timeline[index - 1].time))
})
