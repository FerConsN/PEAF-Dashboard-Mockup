import Panel from './Panel.jsx'
import DeviceControl from './DeviceControl.jsx'
import FaultControls from './FaultControls.jsx'
import { deviceControls } from '../simulation/systemDefinition.js'

export default function MachineControls({ settings, faults, activeFaults, faultEvents, onSettingChange, onFaultChange }) {
  return (
    <Panel id="controls-title" eyebrow="Operator station" title="Machine controls" badge="Simulated">
      <p className="control-intro">Set devices and speeds, then start the simulation.</p>
      <div className="device-controls">
        {deviceControls.map((device) => <DeviceControl key={device.id} device={device} settings={settings} onSettingChange={onSettingChange} />)}
      </div>
      <p className="help-text">Setpoints can be prepared while devices are off or the simulation is paused.</p>
      <FaultControls faults={faults} activeFaults={activeFaults} events={faultEvents} onChange={onFaultChange} />
    </Panel>
  )
}
