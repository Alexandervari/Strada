import test from 'node:test'
import assert from 'node:assert/strict'
import { createBabylonRuntime } from '../src/babylon/runtime.js'

function createBabylon({ webgpuSupported = true, webgpuFails = false } = {}) {
  const calls = []
  class Vector3 {
    constructor(x, y, z) { Object.assign(this, { x, y, z }) }
    static Zero() { return new Vector3(0, 0, 0) }
  }
  class Color4 {
    constructor(r, g, b, a) { Object.assign(this, { r, g, b, a }) }
  }
  class Scene {
    constructor(engine) { this.engine = engine; calls.push('scene:create') }
    render() { calls.push('scene:render') }
    dispose() { calls.push('scene:dispose') }
  }
  class FreeCamera {
    constructor(name, position, scene) { Object.assign(this, { name, position, scene }) }
    setTarget(target) { this.target = target }
  }
  class Engine {
    constructor(canvas, antialias, options) {
      Object.assign(this, { canvas, antialias, options })
      calls.push('webgl:create')
    }
    resize() { calls.push('resize') }
    dispose() { calls.push('webgl:dispose') }
  }
  class WebGPUEngine {
    static get IsSupportedAsync() { return Promise.resolve(webgpuSupported) }
    constructor(canvas, options) {
      Object.assign(this, { canvas, options })
      calls.push('webgpu:create')
    }
    async initAsync() {
      calls.push('webgpu:init')
      if (webgpuFails) throw new Error('WebGPU initialization failed')
    }
    resize() { calls.push('resize') }
    dispose() { calls.push('webgpu:dispose') }
  }
  return {
    calls,
    namespace: { Vector3, Color4, Scene, FreeCamera, Engine, WebGPUEngine }
  }
}

function canvasStub() {
  const listeners = new Map()
  return {
    listeners,
    addEventListener(name, callback) { listeners.set(name, callback) },
    removeEventListener(name) { listeners.delete(name) }
  }
}

test('prefers WebGPU and creates a Babylon scene and camera', async () => {
  const mock = createBabylon()
  const runtime = await createBabylonRuntime(canvasStub(), mock.namespace)

  assert.equal(runtime.backend, 'webgpu')
  assert.ok(runtime.scene)
  assert.equal(runtime.scene.activeCamera, runtime.camera)
  assert.deepEqual(mock.calls.slice(0, 3), ['webgpu:create', 'webgpu:init', 'scene:create'])

  runtime.render()
  runtime.resize()
  assert.ok(mock.calls.includes('scene:render'))
  assert.ok(mock.calls.includes('resize'))
  runtime.dispose()
  assert.ok(mock.calls.includes('scene:dispose'))
  assert.ok(mock.calls.includes('webgpu:dispose'))
})

test('falls back to Babylon WebGL when WebGPU is unsupported', async () => {
  const mock = createBabylon({ webgpuSupported: false })
  const runtime = await createBabylonRuntime(canvasStub(), mock.namespace)

  assert.equal(runtime.backend, 'webgl')
  assert.ok(mock.calls.includes('webgl:create'))
  runtime.dispose()
})

test('falls back to Babylon WebGL when WebGPU initialization fails', async () => {
  const mock = createBabylon({ webgpuFails: true })
  const runtime = await createBabylonRuntime(canvasStub(), mock.namespace)

  assert.equal(runtime.backend, 'webgl')
  assert.ok(mock.calls.includes('webgpu:dispose'))
  assert.ok(mock.calls.includes('webgl:create'))
  runtime.dispose()
})

test('reports unavailable rendering backends', async () => {
  const mock = createBabylon({ webgpuSupported: false })
  await assert.rejects(
    createBabylonRuntime(canvasStub(), { ...mock.namespace, Engine: undefined }),
    /No supported Babylon.js rendering backend/
  )
})

test('releases WebGPU resources on dispose without binding WebGL-only canvas events', async () => {
  const canvas = canvasStub()
  const mock = createBabylon()
  const runtime = await createBabylonRuntime(canvas, mock.namespace)

  assert.equal(runtime.backend, 'webgpu')
  assert.equal(canvas.listeners.has('webglcontextlost'), false)
  runtime.dispose()
  assert.equal(canvas.listeners.size, 0)
  assert.equal(runtime.engine, null)
  assert.equal(runtime.scene, null)
  runtime.dispose()
})

test('binds and removes the WebGL context-loss listener on the WebGL backend', async () => {
  const canvas = canvasStub()
  const mock = createBabylon({ webgpuSupported: false })
  const runtime = await createBabylonRuntime(canvas, mock.namespace)

  assert.equal(runtime.backend, 'webgl')
  assert.ok(canvas.listeners.has('webglcontextlost'))
  runtime.dispose()
  assert.equal(canvas.listeners.size, 0)
})


test('strict WebGPU mode never falls back to WebGL when unsupported', async () => {
  const mock = createBabylon({ webgpuSupported: false })
  await assert.rejects(
    createBabylonRuntime(canvasStub(), mock.namespace, { requireWebGPU: true }),
    /requires WebGPU/
  )
  assert.equal(mock.calls.includes('webgl:create'), false)
})

test('strict WebGPU mode rejects initialization failure without creating WebGL', async () => {
  const mock = createBabylon({ webgpuFails: true })
  await assert.rejects(
    createBabylonRuntime(canvasStub(), mock.namespace, { requireWebGPU: true }),
    /WebGPU initialization failed/
  )
  assert.equal(mock.calls.includes('webgpu:dispose'), true)
  assert.equal(mock.calls.includes('webgl:create'), false)
})

test('WebGPU device loss is reported once and stops further rendering', async () => {
  const mock = createBabylon()
  const lost = {
    callback: null,
    add(callback) { this.callback = callback; return callback },
    remove() { this.callback = null }
  }
  mock.namespace.WebGPUEngine.prototype.onDeviceLostObservable = lost
  let reports = 0
  const runtime = await createBabylonRuntime(canvasStub(), mock.namespace, {
    requireWebGPU: true,
    onDeviceLost: () => { reports++ }
  })
  lost.callback?.({ reason: 'test' })
  lost.callback?.({ reason: 'duplicate' })
  runtime.render()
  assert.equal(reports, 1)
  assert.equal(mock.calls.includes('scene:render'), false)
  runtime.dispose()
})
