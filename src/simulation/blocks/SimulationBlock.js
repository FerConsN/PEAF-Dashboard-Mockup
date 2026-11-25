// Each port maps its signal name to a unit. Stateful blocks provide an initializer.
export class SimulationBlock {
  constructor(id, name, { inputs, outputs, initialState = () => ({}) }, parameters = {}) {
    this.id = id
    this.name = name
    this.inputPorts = inputs
    this.outputPorts = outputs
    this.parameters = parameters
    this.initialState = initialState
    this.initialize()
  }

  initialize(initial = {}) {
    this.inputs = {}
    this.outputs = {}
    this.state = { ...this.initialState(this.parameters), ...initial }
  }

  reset(initial) {
    this.initialize(initial)
  }

  update(dt, inputs = this.inputs) {
    this.inputs = inputs
    this.outputs = this.evaluate(dt, inputs)
    return this.outputs
  }
}
