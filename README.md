# PEAF Dashboard Mockup · v0.4

A dashboard for the AlFrEDo fiber extrusion system, based on MIT FrED, built with React, Vite, JavaScript (JSX), and standard CSS. The Vite project lives directly in this repository root.

## Requirements

- Node.js 20.19+ (20.x), or 22.12+. Node.js 24 is recommended.
- npm (included with Node.js).

## Installation and development

From the repository root, run:

```sh
npm install
npm run dev
```

Open the local address printed by Vite. In a cloud environment, use `npm run dev -- --host 0.0.0.0` when access through the environment's port forwarding is needed.

## Production build

```sh
npm run build
npm run preview
```

The production build is generated in `dist/`. Preview serves that build locally. For repeatable dependency installation with the committed lockfile, use `npm ci`.

## Running a simulation

1. Choose **Cold start** to begin at ambient temperature with zero motor speed and heater duty. Turn on the devices you want to run. To start from the nominal operating point, choose **Healthy steady state**, which enables the devices and initializes the loops when you start.
2. Adjust the feed RPM command, hot-end temperature setpoint, fan duty and spool speed setpoint as needed. The defaults are 0.20 rpm, 96 °C, 30% fan duty and 30 rpm.
3. Open **Fault injection** to enable any of the six faults. Set an onset, duration and magnitude for each enabled fault. Times are relative to the start of the simulation. Changes to a schedule are applied at the next processed simulation boundary.
4. Set **Playback speed** and optionally enter a **Run duration (s)**. Playback speed changes how quickly the simulation advances on screen. A blank duration lets the run continue until paused or reset.
5. Select **Start simulation**. The process view shows the modeled machine motion. **Process trends** shows spool duty and speed, heater duty and temperature, and measured fiber diameter. The duty, speed and temperature charts include both signals at each sensor or actuator interface.
6. **Pause simulation** freezes simulated time and readings. **Resume simulation** continues the same session. **Restart simulation** repeats a completed run with the current settings. **Reset simulation** restores cold start, 1× speed, unlimited duration, and the default setpoints. It also turns all devices off and clears the schedules and records.

The diameter model requires positive nozzle flow and sufficient take-up motion. The **Fiber diameter** panel shows the full run as vertical lines whose height represents diameter, with the latest recorded line highlighted. Long runs are summarized with minimum and maximum readings from successive time intervals. Periods without valid readings leave gaps, and the simulated camera holds its last frame. The dashboard runs locally in the browser with in-memory state.

## Simulation architecture

- `src/simulation/engine.js` composes the plant, controllers and sensors. It advances the plant in fixed 0.01 s steps and updates both PID loops every 0.7 s.
- `src/simulation/config.js`, `blocks/` and `faults/` hold the model constants, reusable blocks and the six fault transformations.
- `src/simulation/useSimulation.js` connects the engine to React and batches UI updates. Samples enter the rolling log every 0.1 s.
- `src/simulation/visualization.js` maps engine outputs to the existing schematic and the synthetic camera. Reduced-motion preferences affect animation only.

See [AlFrEDo digital twin model](docs/digital-twin.md) for the equations, parameter provenance, configurable assumptions, and model limitations.

## Validation

```sh
npm test
npm run build
```

The Node tests cover block equations and units, initialization and timing, qualitative responses to all six faults, invalid diameter, and schematic state. A browser smoke test can use steady-state start and a thermistor drift scheduled a few seconds into the run. The measured temperature should jump by the configured offset, while actual temperature changes gradually and the fault events register at onset and removal.
