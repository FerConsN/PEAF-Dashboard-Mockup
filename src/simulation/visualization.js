import { clamp, config } from './config.js'

export function selectVisualization(state, process) {
  const { signals, samples, status } = state
  const diameter = signals.measuredDiameter ?? samples.at(-1)?.diameter ?? null
  const heat = clamp(signals.temperatureActual / 300, 0, 1)
  const nominalFeedSpeed = config.setpoints.feedRPM * config.stepper.displacementPerRevolution / 60
  return {
    reset: status === 'idle',
    hasFiber: diameter !== null,
    diameter,
    fiberReveal: diameter === null ? 0 : Math.min(1, (samples.length + 1) / 6),
    fiberWidth: clamp(2 + (diameter ?? 0) * 8, 2, 12),
    cameraWidth: clamp(12 + (diameter ?? 0) * 70, 12, 92),
    heatColor: `hsl(${Math.max(20, 145 - heat * 180)} 55% ${90 - heat * 25}%)`,
    heatPercent: heat * 100,
    feedMoving: process.stages.feed.active,
    fanMoving: process.stages.cooling.active,
    spoolMoving: process.collecting,
    fiberMoving: process.sampling,
    feedRate: signals.feedSpeed / nominalFeedSpeed,
    fanRate: signals.fanDutyEffective / config.setpoints.fanDuty,
    spoolRate: signals.spoolSpeedActual / config.setpoints.spoolSpeed,
  }
}
