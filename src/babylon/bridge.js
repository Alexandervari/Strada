import { createBabylonRuntime } from './runtime.js'
import { createRoadMaterials, createBabylonRoadChunk, disposeBabylonRoadChunk } from './road.js'
import { createBabylonVehicleMirror, syncVehicleMirror, syncBabylonCamera } from './vehicle.js'

export class BabylonSceneBridge {
  constructor(canvas, options = {}) {
    this.canvas = canvas
    this.options = options
    this.runtime = null
    this.materials = null
    this.chunks = new Map()
    this.vehicle = null
    this.sourceVehicle = null
    this.disposed = false
  }

  async initialize() {
    this.runtime = await createBabylonRuntime(this.canvas, undefined, this.options)
    this.materials = createRoadMaterials(this.runtime.scene)
    return this
  }

  setRoadChunk(index, packets) {
    if (!this.runtime || this.disposed) return
    const previous = this.chunks.get(index)
    if (previous) disposeBabylonRoadChunk(previous)
    const chunk = createBabylonRoadChunk(this.runtime.scene, packets, {
      start: index,
      materials: this.materials
    })
    this.chunks.set(index, chunk)
  }

  removeRoadChunk(index) {
    const chunk = this.chunks.get(index)
    if (!chunk) return
    disposeBabylonRoadChunk(chunk)
    this.chunks.delete(index)
  }

  setVehicle(source) {
    if (!this.runtime || this.disposed || !source) return
    if (this.sourceVehicle === source && this.vehicle) return
    if (this.vehicle) this.vehicle.dispose(false, false)
    this.sourceVehicle = source
    this.vehicle = createBabylonVehicleMirror(this.runtime.scene, source)
  }

  syncFrame(sourceVehicle, sourceCamera) {
    if (!this.runtime || this.disposed) return
    this.setVehicle(sourceVehicle)
    if (this.vehicle) syncVehicleMirror(this.vehicle, sourceVehicle)
    syncBabylonCamera(this.runtime.camera, sourceCamera)
    this.runtime.render()
  }

  resize() {
    this.runtime?.resize()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const chunk of this.chunks.values()) disposeBabylonRoadChunk(chunk)
    this.chunks.clear()
    this.vehicle?.dispose(false, false)
    this.vehicle = null
    this.sourceVehicle = null
    this.runtime?.dispose()
    this.runtime = null
  }
}
