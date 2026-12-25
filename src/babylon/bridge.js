import { createBabylonRuntime } from './runtime.js'
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { createRoadMaterials, createBabylonRoadChunk, disposeBabylonRoadChunk } from './road.js'
import { createBabylonTerrainMaterial, createBabylonTerrainChunk, disposeBabylonTerrainChunk } from './terrain.js'
import { createBabylonWorldMirror, syncBabylonWorldMirror, disposeBabylonWorldMirror } from './world.js'
import { createBabylonVehicleMirror, syncVehicleMirror, syncBabylonCamera, disposeBabylonVehicleMirror } from './vehicle.js'
import {
  createBabylonLighting, syncBabylonLighting, registerBabylonShadowCasters,
  unregisterBabylonShadowCasters, createBabylonReflections, syncBabylonReflections,
  disposeBabylonLighting
} from './lighting.js'
import { BabylonEffects } from './effects.js'
import { BabylonBloom } from './bloom.js'
import { BabylonColorGrading } from './color-grading.js'
import { BabylonGlare } from './glare.js'
import { BabylonMotionBlur } from './motion-blur.js'
import { BabylonDepthOfField } from './depth-of-field.js'
import { BabylonTemporalAA } from './temporal-aa.js'

function applyWorldReflection(root, texture) {
  if (!root || !texture) return
  for (const mesh of root.getChildMeshes?.(false) || []) {
    if (mesh.metadata?.kind === 'strada-cockpit-mirror-surface') continue
    const materials = mesh.material?.subMaterials || [mesh.material]
    for (const material of materials) {
      if (material) material.reflectionTexture = texture
    }
  }
}

function projectSunToScreen(sourceCamera, sourceSun) {
  if (!sourceCamera?.matrixWorldInverse || !sourceCamera?.projectionMatrix || !sourceSun?.clone) {
    return null
  }
  const direction = sourceSun.clone().transformDirection(sourceCamera.matrixWorldInverse)
  const lightDepth = -direction.z
  direction.applyMatrix4(sourceCamera.projectionMatrix)
  return {
    lightPosition: { x: direction.x * 0.5 + 0.5, y: direction.y * 0.5 + 0.5 },
    lightDepth
  }
}

export class BabylonSceneBridge {
  constructor(canvas, options = {}) {
    this.canvas = canvas
    this.options = options
    this.runtime = null
    this.materials = null
    this.chunks = new Map()
    this.terrainChunks = new Map()
    this.terrainMaterial = null
    this.terrainCenterIndex = null
    this.vehicle = null
    this.sourceVehicle = null
    this.trafficMirrors = new Map()
    this.worldMirrors = new Map()
    this.rearViewCamera = null
    this.rearViewTexture = null
    this.lighting = null
    this.reflections = null
    this.effects = null
    this.bloom = null
    this.colorGrading = null
    this.glare = null
    this.motionBlur = null
    this.depthOfField = null
    this.temporalAA = null
    this.disposed = false
  }

  async initialize() {
    this.runtime = await createBabylonRuntime(this.canvas, undefined, this.options)
    const scene = this.runtime.scene
    scene.metadata ||= {}
    this.rearViewCamera = new FreeCamera('strada-babylon-rear-view-camera', new Vector3(0, 2, 0), scene)
    this.rearViewTexture = new RenderTargetTexture('strada-babylon-rear-view', { width: 672, height: 192 }, scene, false)
    this.rearViewTexture.activeCamera = this.rearViewCamera
    this.rearViewTexture.refreshRate = 1
    this.rearViewTexture.renderList = []
    scene.customRenderTargets.push(this.rearViewTexture)
    scene.metadata.stradaRearViewTexture = this.rearViewTexture
    // Babylon's TAA pipeline must be attached before the other post-processes.
    const migrationProfile = this.options.profile === 'migration'
    this.temporalAA = migrationProfile ? null : new BabylonTemporalAA(scene, this.runtime.camera, this.options.temporalAA)
    this.materials = createRoadMaterials(scene)
    this.terrainMaterial = createBabylonTerrainMaterial(scene)
    this.lighting = createBabylonLighting(scene, {
      shadowMapSize: migrationProfile ? 1024 : undefined,
      blurKernel: migrationProfile ? 4 : undefined,
      ...(this.options.lighting || {})
    })
    this.reflections = createBabylonReflections(scene, this.materials, {
      size: migrationProfile ? 128 : undefined,
      refreshRate: migrationProfile ? 4 : undefined,
      ...(this.options.reflections || {})
    })
    this.effects = new BabylonEffects(scene, {
      rainCount: migrationProfile ? 24 : undefined,
      smokeCount: migrationProfile ? 24 : undefined,
      sparkCount: migrationProfile ? 16 : undefined,
      ...(this.options.effects || {})
    })
    this.bloom = new BabylonBloom(scene, this.runtime.camera, {
      scale: migrationProfile ? 0.35 : undefined,
      kernel: migrationProfile ? 32 : undefined,
      ...(this.options.bloom || {})
    })
    this.colorGrading = new BabylonColorGrading(scene, this.runtime.camera, this.runtime.engine, this.options.colorGrading)
    this.glare = migrationProfile ? null : new BabylonGlare(scene, this.runtime.camera, this.runtime.engine, this.options.glare)
    this.motionBlur = migrationProfile ? null : new BabylonMotionBlur(scene, this.runtime.camera, this.runtime.engine, this.options.motionBlur)
    this.depthOfField = migrationProfile ? null : new BabylonDepthOfField(scene, this.runtime.camera, this.runtime.engine, this.options.depthOfField)
    return this
  }

  setRoadChunk(index, packets) {
    if (!this.runtime || this.disposed) return
    const previous = this.chunks.get(index)
    if (previous) {
      unregisterBabylonShadowCasters(this.lighting, previous)
      disposeBabylonRoadChunk(previous)
    }
    const previousTerrain = this.terrainChunks.get(index)
    if (previousTerrain) {
      disposeBabylonTerrainChunk(previousTerrain)
      this.terrainChunks.delete(index)
    }
    const chunk = createBabylonRoadChunk(this.runtime.scene, packets, {
      start: index,
      materials: this.materials
    })
    this.chunks.set(index, chunk)
    registerBabylonShadowCasters(this.lighting, chunk, true)
    const terrain = createBabylonTerrainChunk(this.runtime.scene, index, { quality: 'low', material: this.terrainMaterial })
    this.terrainChunks.set(index, terrain)
  }

  removeRoadChunk(index) {
    const chunk = this.chunks.get(index)
    if (!chunk) return
    unregisterBabylonShadowCasters(this.lighting, chunk)
    disposeBabylonRoadChunk(chunk)
    this.chunks.delete(index)
    const terrain = this.terrainChunks.get(index)
    if (terrain) {
      disposeBabylonTerrainChunk(terrain)
      this.terrainChunks.delete(index)
    }
  }

  syncTerrainLod(distance) {
    if (!Number.isFinite(distance) || !this.terrainChunks.size) return
    const center = Math.floor(distance / 80)
    if (center === this.terrainCenterIndex) return
    this.terrainCenterIndex = center
    for (const [index, previous] of this.terrainChunks) {
      const quality = Math.abs(index - center) <= 2 ? 'high' : 'low'
      if (previous.metadata?.quality === quality) continue
      const next = createBabylonTerrainChunk(this.runtime.scene, index, { quality, material: this.terrainMaterial })
      disposeBabylonTerrainChunk(previous)
      this.terrainChunks.set(index, next)
    }
  }

  setVehicle(source) {
    if (!this.runtime || this.disposed || !source) return
    if (this.sourceVehicle === source && this.vehicle) return
    if (this.vehicle) {
      unregisterBabylonShadowCasters(this.lighting, this.vehicle)
      disposeBabylonVehicleMirror(this.vehicle)
    }
    this.sourceVehicle = source
    this.vehicle = createBabylonVehicleMirror(this.runtime.scene, source)
    const paint = this.vehicle.metadata?.materials?.[0]
    if (paint && this.reflections?.probe?.cubeTexture) {
      paint.reflectionTexture = this.reflections.probe.cubeTexture
    }
    registerBabylonShadowCasters(this.lighting, this.vehicle, false)
  }

  syncWorld(roots = []) {
    if (!this.runtime || this.disposed) return
    const active = new Set(roots.filter(Boolean))
    for (const source of active) {
      let mirror = this.worldMirrors.get(source)
      if (!mirror) {
        mirror = createBabylonWorldMirror(this.runtime.scene, source, source.name || 'environment')
        this.worldMirrors.set(source, mirror)
        registerBabylonShadowCasters(this.lighting, mirror, true)
        applyWorldReflection(mirror, this.reflections?.probe?.cubeTexture)
      }
      const topologyChanged = syncBabylonWorldMirror(mirror, source)
      if (topologyChanged) {
        registerBabylonShadowCasters(this.lighting, mirror, true)
        applyWorldReflection(mirror, this.reflections?.probe?.cubeTexture)
      }
    }
    for (const [source, mirror] of this.worldMirrors) {
      if (active.has(source)) continue
      unregisterBabylonShadowCasters(this.lighting, mirror)
      disposeBabylonWorldMirror(mirror)
      this.worldMirrors.delete(source)
    }
  }

  syncTraffic(sources = []) {
    if (!this.runtime || this.disposed) return
    const limit = this.options.profile === 'migration'
      ? (this.options.maxTrafficVehicles ?? 6)
      : (this.options.maxTrafficVehicles ?? 16)
    const active = new Set()
    let count = 0
    for (const source of sources) {
      if (!source || count >= limit) continue
      active.add(source)
      let mirror = this.trafficMirrors.get(source)
      if (!mirror) {
        mirror = createBabylonVehicleMirror(this.runtime.scene, source)
        this.trafficMirrors.set(source, mirror)
        registerBabylonShadowCasters(this.lighting, mirror, false)
      }
      syncVehicleMirror(mirror, source)
      count++
    }
    for (const [source, mirror] of this.trafficMirrors) {
      if (active.has(source)) continue
      unregisterBabylonShadowCasters(this.lighting, mirror)
      disposeBabylonVehicleMirror(mirror)
      this.trafficMirrors.delete(source)
    }
  }

  syncFrame(sourceVehicle, sourceCamera, environment = {}) {
    if (!this.runtime || this.disposed) return
    this.setVehicle(sourceVehicle)
    if (this.vehicle) syncVehicleMirror(this.vehicle, sourceVehicle)
    this.syncWorld(environment.worldRoots)
    this.syncTraffic(environment.traffic)
    syncBabylonCamera(this.runtime.camera, sourceCamera)
    this.syncTerrainLod(environment.distance)
    this.syncRearView(environment.rearCamera)
    syncBabylonLighting(this.lighting, environment.uniforms, this.runtime.camera)
    syncBabylonReflections(this.reflections, this.runtime.camera, this.chunks, this.vehicle, this.worldMirrors, this.terrainChunks)
    const dusk = environment.uniforms?.dusk?.value ?? environment.uniforms?.dusk ?? 0
    const projectedSun = projectSunToScreen(sourceCamera, environment.uniforms?.sun?.value)
    this.bloom?.update({ dusk, rain: environment.rain })
    this.colorGrading?.update({ dusk, rain: environment.rain, time: environment.time })
    this.glare?.update({
      ...projectedSun,
      aspect: sourceCamera?.aspect,
      dusk,
      rain: environment.rain
    })
    this.motionBlur?.update({
      speed: environment.speed,
      enabled: environment.motion,
      aspect: sourceCamera?.aspect
    })
    const far = environment.cameraFar
    const focusDistance = Number.isFinite(environment.lensFocus) && Number.isFinite(far) && far > 0
      ? environment.lensFocus / far
      : undefined
    this.depthOfField?.update({
      enabled: !!environment.still && Number.isFinite(environment.lensRadius) && environment.lensRadius > 0,
      focusDistance,
      aperture: environment.lensRadius,
      aspect: sourceCamera?.aspect
    })
    this.temporalAA?.update({ enabled: environment.temporalAA !== false })
    this.effects?.update({
      camera: this.runtime.camera,
      rain: environment.rain,
      time: environment.time,
      crashFx: environment.crashFx
    })
    this.runtime.render()
  }

  syncRearView(sourceCamera) {
    if (!this.rearViewTexture || !sourceCamera) return
    syncBabylonCamera(this.rearViewCamera, sourceCamera)
    const meshes = []
    const append = root => {
      for (const mesh of root?.getChildMeshes?.(false) || []) {
        if (mesh.metadata?.kind !== 'strada-cockpit-mirror-surface') meshes.push(mesh)
      }
    }
    for (const root of this.chunks.values()) append(root)
    for (const root of this.terrainChunks.values()) append(root)
    for (const root of this.worldMirrors.values()) {
      if (root.metadata?.source?.name === 'Verona | driver compartment') continue
      append(root)
    }
    append(this.vehicle)
    for (const root of this.trafficMirrors.values()) append(root)
    this.rearViewTexture.renderList = meshes
  }

  resize() {
    this.runtime?.resize()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const [index, chunk] of this.chunks) {
      unregisterBabylonShadowCasters(this.lighting, chunk)
      disposeBabylonRoadChunk(chunk)
      this.chunks.delete(index)
    }
    for (const terrain of this.terrainChunks.values()) disposeBabylonTerrainChunk(terrain)
    this.terrainChunks.clear()
    this.terrainMaterial?.dispose?.()
    this.terrainMaterial = null
    if (this.vehicle) {
      unregisterBabylonShadowCasters(this.lighting, this.vehicle)
      disposeBabylonVehicleMirror(this.vehicle)
    }
    for (const mirror of this.trafficMirrors.values()) {
      unregisterBabylonShadowCasters(this.lighting, mirror)
      disposeBabylonVehicleMirror(mirror)
    }
    this.trafficMirrors.clear()
    for (const mirror of this.worldMirrors.values()) {
      unregisterBabylonShadowCasters(this.lighting, mirror)
      disposeBabylonWorldMirror(mirror)
    }
    this.worldMirrors.clear()
    if (this.rearViewTexture) {
      const targets = this.runtime?.scene?.customRenderTargets
      if (targets) {
        const index = targets.indexOf(this.rearViewTexture)
        if (index >= 0) targets.splice(index, 1)
      }
      this.rearViewTexture.dispose()
      this.rearViewTexture = null
    }
    this.rearViewCamera?.dispose()
    this.rearViewCamera = null
    this.vehicle = null
    this.sourceVehicle = null
    this.effects?.dispose()
    this.effects = null
    this.temporalAA?.dispose()
    this.temporalAA = null
    this.depthOfField?.dispose()
    this.depthOfField = null
    this.motionBlur?.dispose()
    this.motionBlur = null
    this.glare?.dispose()
    this.glare = null
    this.bloom?.dispose()
    this.bloom = null
    this.colorGrading?.dispose()
    this.colorGrading = null
    disposeBabylonLighting(this.lighting, this.reflections)
    this.lighting = null
    this.reflections = null
    this.runtime?.dispose()
    this.runtime = null
  }
}
