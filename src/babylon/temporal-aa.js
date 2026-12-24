import { TAARenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/taaRenderingPipeline.js'

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

export class BabylonTemporalAA {
  constructor(scene, camera, options = {}) {
    if (!scene || !camera) {
      throw new TypeError('A Babylon scene and camera are required')
    }

    const existingPrePassRenderer = options.prePassRenderer || scene.prePassRenderer || null
    this.scene = scene
    this.ownsPrePassRenderer = !existingPrePassRenderer
    this.prePassRenderer = existingPrePassRenderer || scene.enablePrePassRenderer?.() || null
    const canReproject = !!this.prePassRenderer

    this.options = {
      enabled: options.enabled ?? true,
      samples: options.samples ?? 8,
      factor: options.factor ?? 0.08,
      clampHistory: options.clampHistory ?? true,
      reprojectHistory: options.reprojectHistory ?? canReproject,
      disableOnCameraMove: options.disableOnCameraMove ?? !canReproject
    }
    this.disposed = false

    this.pipeline = new TAARenderingPipeline(
      'strada-temporal-aa',
      scene,
      [camera]
    )
    this.applyParameters()
  }

  applyParameters() {
    const p = this.options
    this.pipeline.isEnabled = p.enabled
    this.pipeline.samples = p.samples
    this.pipeline.factor = p.factor
    this.pipeline.clampHistory = p.clampHistory
    // Reprojection is enabled only when the scene has a pre-pass renderer
    // that can provide per-pixel velocity. Without it, camera movement
    // disables history to avoid ghost trails from stale screen-space samples.
    this.pipeline.reprojectHistory = p.reprojectHistory && !!this.scene.prePassRenderer
    this.pipeline.disableOnCameraMove = p.disableOnCameraMove
  }

  update({ enabled } = {}) {
    if (this.disposed) return
    if (typeof enabled === 'boolean') {
      this.options.enabled = enabled
      this.applyParameters()
    }
  }

  setParameters(parameters = {}) {
    if (this.disposed) return
    if (Number.isFinite(parameters.samples)) {
      this.options.samples = Math.round(clamp(parameters.samples, 2, 32))
    }
    if (Number.isFinite(parameters.factor)) {
      this.options.factor = clamp(parameters.factor, 0.01, 0.25)
    }
    if (typeof parameters.clampHistory === 'boolean') this.options.clampHistory = parameters.clampHistory
    if (typeof parameters.reprojectHistory === 'boolean') {
      this.options.reprojectHistory = parameters.reprojectHistory
    }
    if (typeof parameters.disableOnCameraMove === 'boolean') {
      this.options.disableOnCameraMove = parameters.disableOnCameraMove
    }
    this.applyParameters()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.pipeline.dispose()
    if (this.ownsPrePassRenderer && this.prePassRenderer) {
      this.scene.disablePrePassRenderer?.()
    }
  }
}
