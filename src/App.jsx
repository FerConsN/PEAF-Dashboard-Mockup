import fiberMark from './assets/fiber-mark.svg'
import ProcessVisualization from './components/ProcessVisualization.jsx'
import MachineControls from './components/MachineControls.jsx'
import SensorReadings from './components/SensorReadings.jsx'
import DiameterMonitor from './components/DiameterMonitor.jsx'
import ProcessTrends from './components/ProcessTrends.jsx'
import useSimulation from './simulation/useSimulation.js'
import SimulationControls from './components/SimulationControls.jsx'

const statusLabels = { idle: 'Simulation ready', running: 'Simulation running', paused: 'Simulation paused', completed: 'Simulation complete' }

export default function App() {
  const { state, process, changeSetting, changeFault, changeMode, changePlaybackSpeed, changeDuration, start, pause, reset } = useSimulation()

  return (
    <>
      <a className="skip-link" href="#main">Skip to dashboard</a>
      <header className="app-header">
        <a className="brand" href="./" aria-label="PEAF dashboard home"><img src={fiberMark} alt="" /><span>PEAF<span className="brand-divider">/</span><span className="brand-caption">Process lab</span></span></a>
        <span className="environment-label"><span className="small-dot" />Simulation workspace</span>
      </header>
      <main id="main" className="dashboard">
        <div className="page-heading">
          <div><p className="eyebrow">AlFrEDo · Fiber extrusion</p><h1>From solid stick to fiber.</h1><p className="page-description">Explore the AlFrEDo system, based on MIT FrED, one stage at a time.</p></div>
          <div className={`status-pill ${state.status === 'running' ? 'active' : ''}`} role="status"><span className="small-dot" />{statusLabels[state.status]}</div>
        </div>
        <div className="demo-banner"><span className="demo-label">DIGITAL TWIN</span><p>Grey-box model of AlFrEDo with simulated sensor readings.</p><span className="version-label">v0.4</span></div>
        <SimulationControls status={state.status} elapsed={state.signals.time} mode={state.mode}
          playbackSpeed={state.playbackSpeed} duration={state.duration} message={process.message}
          onChangeMode={changeMode} onChangePlaybackSpeed={changePlaybackSpeed} onChangeDuration={changeDuration}
          onStart={start} onPause={pause} onReset={reset} />
        <div className="dashboard-grid">
          <ProcessVisualization state={state} process={process} />
          <MachineControls settings={state.settings} faults={state.faults} activeFaults={state.signals.activeFaults} faultEvents={state.faultEvents} onSettingChange={changeSetting} onFaultChange={changeFault} />
          <SensorReadings signals={state.signals} sampling={process.sampling} />
          <DiameterMonitor samples={state.diameterTimeline} elapsed={state.signals.time} sampling={process.sampling} />
          <ProcessTrends history={state.history} signals={state.signals} />
        </div>
        <footer className="app-footer"><span>PEAF · AlFrEDo workspace</span><span>Local demo / No machine connection</span></footer>
      </main>
    </>
  )
}
