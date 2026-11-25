export const faultDefinitions = {
  feedSlip: { label: 'Feed slip', signal: 'feedHealth', healthy: 1 },
  encoderMissed: { label: 'Missed encoder counts', signal: 'encoderHealth', healthy: 1 },
  bearingWear: { label: 'Bearing wear', signal: 'driveHealth', healthy: 1 },
  heaterDegraded: { label: 'Heater degraded', signal: 'heaterHealth', healthy: 1 },
  fanDegraded: { label: 'Fan degraded', signal: 'fanHealth', healthy: 1 },
  thermistorDrift: { label: 'Thermistor drift', signal: 'thermistorOffset', healthy: 0 },
}

const healthyState = Object.fromEntries(Object.values(faultDefinitions).map(({ signal, healthy }) => [signal, healthy]))

export class FaultManager {
  constructor(defaults) {
    this.defaults = defaults
    this.reset()
  }

  reset() {
    this.schedule = []
    this.events = []
    this.health = { ...healthyState }
    this.active = new Map()
  }

  setSchedule(faults) {
    const ids = new Set()
    this.schedule = faults.map(({ id, enabled = true, onset = 120, duration = this.defaults.defaultDuration, magnitude = this.defaults[id] }) => {
      if (!Object.hasOwn(faultDefinitions, id) || ids.has(id)) throw new RangeError(`Unknown or repeated fault ${id}.`)
      ids.add(id)
      if (typeof enabled !== 'boolean' || !Number.isFinite(onset) || onset < 0 || !Number.isFinite(duration) || duration <= 0
        || !Number.isFinite(onset + duration) || !Number.isFinite(magnitude)
        || (id !== 'thermistorDrift' && (magnitude < 0 || magnitude > 1))) {
        throw new RangeError(`Invalid schedule for ${id}.`)
      }
      // Normalize decimal boundaries such as 0.1 + 0.2 to match the simulation clock.
      return { id, enabled, onset: Number(onset.toPrecision(15)), end: Number((onset + duration).toPrecision(15)), magnitude }
    }).filter(({ enabled }) => enabled)
  }

  evaluate(time) {
    for (const [id, magnitude] of this.active) {
      if (this.schedule.some((fault) => fault.id === id && time >= fault.onset && time < fault.end)) continue
      this.events.push({ id, type: 'removed', time, magnitude })
      const { signal, healthy } = faultDefinitions[id]
      this.health[signal] = healthy
      this.active.delete(id)
    }
    for (const { id, onset, end, magnitude } of this.schedule) {
      if (time < onset || time >= end || this.active.get(id) === magnitude) continue
      this.events.push({ id, type: this.active.has(id) ? 'changed' : 'applied', time, magnitude })
      this.active.set(id, magnitude)
      this.health[faultDefinitions[id].signal] = magnitude
    }
    return this.health
  }
}
