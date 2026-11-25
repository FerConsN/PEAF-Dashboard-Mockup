// Provenance and units are documented in docs/digital-twin.md.
export const config = {
  simulation: { plantDt: 0.01, controllerDt: 0.7, loggingDt: 0.1, historyLimit: 3601 },
  setpoints: { spoolSpeed: 30, temperature: 96, feedRPM: 0.2, fanDuty: 0.30 },
  motor: { Km: 0.410, omega0: 18.9, uMin: 15, tau: 0.4 },
  speedPID: { Kp: 0.5, Ki: 0.5, Kd: 0.05, outputMin: 0, outputMax: 100, antiWindup: true },
  temperaturePID: { Kp: 1.00, Ki: 0.001, Kd: 0.05, outputMin: 0, outputMax: 100, antiWindup: true },
  thermal: { K2: 0.00940, K3: 0.00149, ambientTemperature: 25 },
  nozzle: { kQ: 0.39, preformDiameter: 7, Tmelt: 60, Tok: 74 },
  diameter: { cT: 0.0018, cFan: -0.117, tau: 25, referenceTemperature: 96, referenceFanDuty: 0.30, minTakeUpSpeed: 1 },
  encoder: { countsPerRevolution: 4704 },
  spool: { initialRadius: 25, transmissionRatio: 1 },
  stepper: { displacementPerRevolution: 60 },
  thermistor: { tau: 1 },
  diameterSensor: { tau: 0, resolution: 0, noiseAmplitude: 0, seed: 1 },
  faults: { feedSlip: 0.70, encoderMissed: 0.80, bearingWear: 0.65, heaterDegraded: 0.60, fanDegraded: 0.30, thermistorDrift: 8, defaultDuration: 180 },
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export function intervalSteps(interval, plantDt) {
  const steps = Math.round(interval / plantDt)
  if (!Number.isSafeInteger(steps) || steps < 1 || Math.abs(interval / plantDt - steps) > 1e-9) {
    throw new RangeError('Controller and logging intervals must be positive multiples of the plant step.')
  }
  return steps
}

export function resolveConfig(overrides = {}) {
  const resolved = Object.fromEntries(Object.entries(config).map(([group, defaults]) => {
    const parameters = { ...defaults, ...overrides[group] }
    for (const [name, defaultValue] of Object.entries(defaults)) {
      const value = parameters[name]
      if (typeof defaultValue === 'boolean' ? typeof value !== 'boolean' : !Number.isFinite(value)) {
        throw new TypeError(`Invalid simulation parameter ${group}.${name}`)
      }
    }
    return [group, parameters]
  }))

  const { simulation, motor, thermal, nozzle, diameter, encoder, spool, stepper, thermistor, diameterSensor, setpoints, faults } = resolved
  const positive = {
    'simulation.plantDt': simulation.plantDt, 'motor.Km': motor.Km, 'motor.tau': motor.tau,
    'thermal.K2': thermal.K2, 'thermal.K3': thermal.K3, 'nozzle.preformDiameter': nozzle.preformDiameter,
    'diameter.tau': diameter.tau, 'diameter.minTakeUpSpeed': diameter.minTakeUpSpeed,
    'encoder.countsPerRevolution': encoder.countsPerRevolution, 'spool.initialRadius': spool.initialRadius,
    'spool.transmissionRatio': spool.transmissionRatio, 'stepper.displacementPerRevolution': stepper.displacementPerRevolution,
    'thermistor.tau': thermistor.tau, 'faults.defaultDuration': faults.defaultDuration,
  }
  for (const [name, value] of Object.entries(positive)) {
    if (value <= 0) throw new RangeError(`${name} must be positive.`)
  }
  for (const name of ['speedPID', 'temperaturePID']) {
    const { Kp, Ki, Kd, outputMin, outputMax } = resolved[name]
    if (Math.min(Kp, Ki, Kd, outputMin) < 0 || outputMax > 100 || outputMax <= outputMin) {
      throw new RangeError(`Invalid gains or duty limits for ${name}.`)
    }
  }
  if (nozzle.Tok <= nozzle.Tmelt || nozzle.kQ < 0 || motor.uMin <= 0 || motor.uMin > 100 || motor.omega0 < 0) {
    throw new RangeError('Invalid motor or nozzle parameters.')
  }
  if (setpoints.spoolSpeed < 0 || setpoints.feedRPM < 0 || setpoints.fanDuty < 0 || setpoints.fanDuty > 1 || diameter.referenceFanDuty < 0 || diameter.referenceFanDuty > 1) {
    throw new RangeError('Invalid speed setpoint or normalized fan duty.')
  }
  if (Math.min(diameterSensor.tau, diameterSensor.resolution, diameterSensor.noiseAmplitude) < 0 || !Number.isInteger(diameterSensor.seed)) {
    throw new RangeError('Invalid diameter sensor settings.')
  }
  const healthFactors = [faults.feedSlip, faults.encoderMissed, faults.bearingWear, faults.heaterDegraded, faults.fanDegraded]
  if (healthFactors.some((factor) => factor < 0 || factor > 1)) throw new RangeError('Fault health factors must be between 0 and 1.')
  if (!Number.isSafeInteger(simulation.historyLimit) || simulation.historyLimit < 1) {
    throw new RangeError('Simulation history limit must be a positive integer.')
  }
  intervalSteps(simulation.controllerDt, simulation.plantDt)
  intervalSteps(simulation.loggingDt, simulation.plantDt)
  if (simulation.plantDt > Math.min(motor.tau, 1 / thermal.K3, thermistor.tau, diameter.tau, diameterSensor.tau || Infinity)) {
    throw new RangeError('The plant step must be no larger than any enabled first-order time constant.')
  }
  return resolved
}
