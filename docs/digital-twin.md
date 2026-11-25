# AlFrEDo digital twin model

The dashboard runs a free-running grey-box reconstruction of the Fiber Extrusion Device (FrED). The spool speed and hot-end temperature have independent PID loops. Feed and cooling are open loop, and the diameter sensor supplies readings for display and logging.

## Research reference

Leonardo Andrade Flores et al., *Fault-response fidelity of a digital twin calibrated under healthy operation: Paired physical-digital fault injection in closed-loop fiber extrusion*, supplied NAMRC 55 manuscript. Section 3.2, Figure 2 and Equations 1–6 describe model topology and dynamics. Tables 2 and 3 specify faults and model constants. Sections 4.1 and 4.2 describe gains, acquisition and calibration. Table 4 provides the operating points.

## Signals and equations

| Block | Calculation | Signal units |
| --- | --- | --- |
| Speed and temperature sums | `error = setpoint - measured` | rpm or °C |
| Discrete PID | `I_trial = I + error × Δt`<br>`D = (error - previousError) / Δt`<br>`u = clamp(Kp × error + Ki × I_trial + Kd × D)` | Error in rpm or °C, output duty in % (0–100) |
| DC motor (1–2) | `u_eff = u × driveHealth`<br>`ω_ss = ω₀ + Kₘ × u_eff` when `u_eff ≥ u_min`, otherwise zero<br>`dω/dt = (ω_ss - ω) / τ_motor` | Duty in %, speed in rpm |
| Spool | `v_takeup = 2π × radius × ω / (60 × transmissionRatio)` | Radius in mm, take-up speed in mm/s |
| Encoder | `Δcount = ω × 4704 × encoderHealth × dt / 60`<br>`ω_measured = 60 × windowCounts / (4704 × windowTime)` | Position in counts, measured speed in rpm |
| Heater and hot-end (3) | `u_eff = u × heaterHealth`<br>`dT/dt = K₂ × u_eff - K₃ × (T - T_ambient)` | Duty in %, temperature in °C |
| Thermistor | `dT_sensor/dt = (T - T_sensor) / τ_thermistor`<br>`T_measured = T_sensor + offset` | °C |
| Feed stepper | `rpm_eff = rpm_commanded × feedHealth`<br>`v_feed = rpm_eff × displacementPerRevolution / 60` | rpm, mm/s |
| Fan | `fan_eff = fan_commanded × fanHealth` | Normalized duty (0–1) |
| Nozzle (4) | `η = clamp((T - T_melt) / (T_ok - T_melt), 0, 1)`<br>`Q = kQ × (π / 4) × D_preform² × v_feed × η` | Temperature in °C, preform diameter in mm, flow in mm³/s, dimensionless efficiency |
| Drawing (5–6) | `f = 1 + cT × (T - T_ref) + cFan × (fan_eff - fan_ref)`<br>`d_target = sqrt(4Q / (π × v_takeup)) × f`<br>`dd/dt = (d_target - d) / τ_diameter` | Dimensionless correction, diameter in mm |
| Diameter sensor | `d_measured = d` by default. Optional first-order filter, seeded uniform additive noise, and quantization by resolution | mm |

All time values are in seconds. The UI accepts fan duty as a percentage and divides by 100 before passing it to the engine. Both feedback sums use measured values. The nozzle and the drawing model use actual state or effective actuator signals. The five trend plots show both versions of the spool and temperature signals, both versions of motor and heater duty, and the measured diameter.

## Paper values

| Parameter | Value | Provenance |
| --- | --- | --- |
| `Km`, `omega0`, `uMin`, motor `tau` | 0.410 rpm/%, 18.9 rpm, 15%, 0.4 s | Table 3 and §4.2, fault-free spool plateaus and step fits |
| `K2`, `K3` | 0.00940 °C/s/%, 0.00149 s⁻¹ | Table 3 and §4.2, open-loop heater step test |
| `kQ`, `cT`, `cFan`, diameter `tau` | 0.39, 0.0018 °C⁻¹, −0.117 per unit fan fraction, 25 s | Table 3 and §4.2, healthy extrusion with the micrometer. The numeric `cFan` is from the paper and the fraction convention is an implementation choice. |
| `Tmelt`, `Tok`, preform diameter | 60 °C, 74 °C, 7 mm | Table 3 reports assumed melt thresholds. §3.1 and §4.1 specify the preform. |
| Speed PID `Kp`, `Ki`, `Kd` | 0.5, 0.5, 0.05 | §4.1 |
| Temperature PID `Kp`, `Ki`, `Kd` | 1.00, 0.001, 0.05 | §4.1 |
| Plant step, controller period, encoder resolution | 0.01 s, 0.7 s, 4,704 counts/rev | §3.2. The controller period reflects the median observed physical update interval. |
| Default operating point | 30 rpm spool, 96 °C, 0.20 rpm feed, 30% fan duty | Table 4, sessions 3 and 4 |
| Default fault duration | 180 s | §3.3 and §4.3 |

## Configurable reconstruction choices

| Choice | Default and effect |
| --- | --- |
| Ambient and thermistor lag | 25 °C and 1 s. Ambient sets cold-start temperature and thermal loss. The thermistor lag affects temperature feedback and the time history of its readings. |
| Take-up geometry | Constant 25 mm radius and 1:1 transmission. These set linear take-up for a given motor speed. The spool block accepts radius as an input for future winding behavior. |
| Stepper geometry | 60 mm/rev effective travel. This converts the feed RPM command to linear material speed and directly scales nozzle flow. |
| Melt and fan conventions | Linear rise between melt thresholds. Fan duty is a fraction in the correction. Reference values are 96 °C and 0.30, where the empirical multiplier equals one in healthy operation. |
| PID implementation | Error derivative, 0–100% clamping, conditional integration that rejects windup in the saturation direction, and zero derivative on the first update of a cold or re-enabled loop. Turning off a controlled device resets its PID and duty immediately. |
| Encoder algorithm | Fractional counts accumulate over each controller interval. A measurement is updated at the end of the interval and held, so a fault inside a window changes only the counts accrued while active. |
| Numerical integration | Fixed forward Euler for plant states using the preceding boundary's commands and diameter target. The thermistor filters the latest integrated temperature. Controller and logging periods must be integer multiples of the plant step. |
| Valid drawing | Flow must be positive, take-up at least 1 mm/s, and the correction factor positive. The first valid output starts at its algebraic target. During invalid intervals, current diameter is `null` and the internal fiber state is held for recovery. The trend has a gap and observation history retains the last valid reading. |
| Diameter sensor | Ideal by default. Filter time constant (s), noise amplitude (mm), resolution (mm) and deterministic seed are configurable. Filtering restarts at the first valid reading after a gap. The experimental instrument was a Keyence IG-028 laser micrometer. The dashboard camera is a synthetic display of the modeled reading. |
| Logging and UI clock | Snapshots every 0.1 s, approximating the paper's acquisition rate. The process trends use a rolling log of 3,601 snapshots, covering up to six minutes. The diameter panel uses a diameter-only log from the start of the run and retains the extrema of successive intervals when the display needs fewer lines. The machine visualization and simulated camera use the most recent valid readings. The browser converts elapsed time and the selected playback speed into integer plant steps and refreshes at roughly 10 Hz. The plant, controller and logging time intervals are fixed as playback speed changes. Pause holds the last completed step and Resume starts a fresh wall-clock interval. |

The constants are in [config.js](../src/simulation/config.js). Non-finite or missing numerical overrides and invalid time steps are rejected at engine construction. Changes to the provisional spool and stepper geometry shift the absolute diameter. The default modeled diameter of about 0.221 mm is a consequence of those settings.

## Initialization and faults

Cold start initializes zero motor and heater duty, zero motor speed and counts, ambient hot-end and thermistor readings, and invalid diameter. The first PID update is at 0.7 s. In the dashboard, devices start off and can be enabled individually. Healthy steady-state start uses the inverse motor curve and thermal balance to preload both duties and PID integrals. At the default point this gives 27.07% motor duty and 11.25% heater duty. The drawing and sensor states begin at their healthy values. If an entered setpoint is unreachable, the initial physical state reflects the achievable duty and plant output. Selecting steady state in the dashboard enables all four devices, which remain individually editable before starting.

Runs can have an optional duration in simulated seconds. The engine stops advancement at the first plant boundary at or beyond the requested duration. Shortening the duration below the current time completes the run at the current boundary. A restart begins from time zero and retains the startup mode, device settings, fault schedule, playback speed and duration.

Faults are disabled initially, with a proposed onset of 120 s. Each class can be scheduled independently and may overlap the others. A fault applies from onset inclusive to onset plus duration exclusive. Times off the plant grid take effect at the next plant boundary. The manager restores the relevant healthy value and logs each transition at its effective simulation time. Schedule edits take effect at the next processed boundary. The two PID gains and setpoints stay fixed under fault injection.

| Table 2 fault | Injection point | Default transformation |
| --- | --- | --- |
| Feed slip | Stepper RPM | × 0.70 |
| Missed encoder counts | Accumulated count increment | × 0.80 |
| Bearing wear | Effective motor duty | × 0.65 |
| Heater degraded | Effective heater duty | × 0.60 |
| Fan degraded | Effective fan duty | × 0.30 |
| Thermistor drift | Measured thermistor temperature | +8 °C |

## Engine and validation

`DigitalTwin` composes the blocks. Each block exposes its ID, display name, units, parameters, current inputs, outputs and state. `advance(steps)` progresses fixed plant steps, and `getSignals()` returns a flat snapshot. `history` and `faults.events` hold in-memory records. [Engine source](../src/simulation/engine.js)

The following Node.js example runs an encoder fault from the repository root.

```js
import { DigitalTwin } from './src/simulation/engine.js'

const twin = new DigitalTwin({
  mode: 'steady',
  faults: [{ id: 'encoderMissed', onset: 5, duration: 180 }],
})
twin.advance(12_000)
console.log(twin.getSignals(), twin.faults.events)
```

Run `npm test` to check experiment-derived equations, controller timing, steady and cold starts, all six qualitative fault responses, invalid operations, reset, and visualization mappings. The 25% heater test approaches 182.72 °C with 25 °C ambient, a mathematical extrapolation of the hot-end equation. The nozzle produces 1.5009 mm³/s at 0.1 mm/s fully melted feed. With 1 mm³/s flow, 20 mm/s take-up and unit correction, steady diameter is 0.2523 mm.

## Scope and fidelity

The model assumes negligible fiber tension on the motor, independent thermal and spool loops, and diameter measurement outside both controllers. Fan duty affects the empirical diameter correction. The empirical factors permit deviations from exact mass conservation. The paper calibrated the nozzle and diameter model at a fixed 0.2 rpm feed and 39 rpm spool, so it did not identify their effects independently or establish quantitative fault fidelity. The simplified model has no transport delay, dynamic winding, fiber-break model, hardware synchronization, or persistent log storage.
