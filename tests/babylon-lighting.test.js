import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createBabylonLighting, syncBabylonLighting, registerBabylonShadowCasters,
  unregisterBabylonShadowCasters, createBabylonReflections, syncBabylonReflections,
  disposeBabylonLighting
} from '../src/babylon/lighting.js'

function mockBabylon() {
  const calls = []
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.set(x, y, z) }
    set(x, y, z) { Object.assign(this, { x, y, z }); return this }
    copyFrom(v) { return this.set(v.x, v.y, v.z) }
    static Zero() { return new Vector3() }
  }
  class Color3 extends Vector3 {}
  class HemisphericLight {
    constructor(name, direction) { Object.assign(this, { name, direction, diffuse: new Color3(), groundColor: new Color3() }); calls.push('ambient:create') }
  }
  class DirectionalLight {
    constructor(name, direction) { Object.assign(this, { name, direction, position: new Vector3(), diffuse: new Color3() }); calls.push('sun:create') }
  }
  class ShadowGenerator {
    constructor(size, light) { Object.assign(this, { size, light }); calls.push('shadows:create') }
    addShadowCaster(mesh) { calls.push(['add', mesh.name]) }
    removeShadowCaster(mesh) { calls.push(['remove', mesh.name]) }
    dispose() { calls.push('shadows:dispose') }
  }
  class ReflectionProbe {
    constructor(name, size) { Object.assign(this, { name, size, cubeTexture: { level: 1 }, position: new Vector3(), renderList: [] }); calls.push('probe:create') }
    dispose() { calls.push('probe:dispose') }
  }
  return { calls, BABYLON: { Vector3, Color3, HemisphericLight, DirectionalLight, ShadowGenerator, ReflectionProbe } }
}

test('creates a Babylon light rig with a shadow generator', () => {
  const { calls, BABYLON } = mockBabylon()
  const rig = createBabylonLighting({ lights: [] }, { shadowMapSize: 512 }, BABYLON)
  assert.equal(rig.shadows.size, 512)
  assert.equal(rig.sun.name, 'strada-sun-light')
  assert.ok(calls.includes('shadows:create'))
})

test('maps STRADA sun key and bounce values into Babylon lights', () => {
  const { BABYLON } = mockBabylon()
  const rig = createBabylonLighting({ lights: [] }, {}, BABYLON)
  const camera = { position: new BABYLON.Vector3(10, 5, -2) }
  syncBabylonLighting(rig, {
    sun: { value: new BABYLON.Vector3(0.2, 0.8, -0.4) },
    keyLight: { value: new BABYLON.Vector3(1, 0.8, 0.6) },
    bounce: { value: new BABYLON.Vector3(0.4, 0.5, 0.6) },
    mist: { value: new BABYLON.Vector3(0.7, 0.8, 0.9) }
  }, camera)
  assert.equal(rig.sun.direction.x, -0.2)
  assert.equal(rig.sun.direction.y, -0.8)
  assert.equal(rig.sun.position.x, 46)
  assert.equal(rig.ambient.diffuse.y, 0.5)
})

test('registers and unregisters live road and vehicle shadow casters', () => {
  const { calls, BABYLON } = mockBabylon()
  const rig = createBabylonLighting({ lights: [] }, {}, BABYLON)
  const mesh = { name: 'road-mesh' }
  const root = { getChildMeshes: () => [mesh] }
  registerBabylonShadowCasters(rig, root)
  registerBabylonShadowCasters(rig, root)
  assert.equal(mesh.receiveShadows, true)
  assert.equal(calls.filter(call => Array.isArray(call) && call[0] === 'add').length, 1)
  unregisterBabylonShadowCasters(rig, root)
  assert.ok(calls.some(call => Array.isArray(call) && call[0] === 'remove'))
})

test('keeps reflection probe render lists synchronized with streamed geometry', () => {
  const { BABYLON } = mockBabylon()
  const roadMaterial = { reflectionTexture: null }
  const streamMaterial = { reflectionTexture: null }
  const reflections = createBabylonReflections({}, { road: roadMaterial, stream: streamMaterial }, {}, BABYLON)
  assert.equal(roadMaterial.reflectionTexture, reflections.probe.cubeTexture)
  assert.equal(streamMaterial.reflectionTexture.level, 0.384)
  const roadMesh = { name: 'road' }, carMesh = { name: 'car' }
  const chunks = new Map([[0, { getChildMeshes: () => [roadMesh] }]])
  const vehicle = { getChildMeshes: () => [carMesh] }
  const camera = { position: new BABYLON.Vector3(3, 4, 5) }
  syncBabylonReflections(reflections, camera, chunks, vehicle)
  assert.deepEqual(reflections.probe.renderList, [roadMesh, carMesh])
  assert.equal(reflections.probe.position.x, 3)
  disposeBabylonLighting(null, reflections)
})
