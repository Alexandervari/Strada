import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { createVehicleProxy, syncVehicleProxy, updateFollowCamera } from '../src/babylon/vehicle.js'

test('creates a Babylon vehicle proxy without touching the source simulation', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const proxy = createVehicleProxy(scene)
  assert.equal(proxy.name, 'strada-vehicle-proxy')
  assert.equal(proxy.getChildMeshes().length, 6)
  assert.equal(proxy.metadata.wheels.length, 4)
  assert.equal(proxy.metadata.kind, 'strada-babylon-vehicle-proxy')
  scene.dispose()
  engine.dispose()
})

test('copies source vehicle transforms into the Babylon proxy', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const proxy = createVehicleProxy(scene)
  const source = {
    position: { x: 12, y: 2, z: -44 },
    quaternion: { x: 0, y: 0.25, z: 0, w: 0.9682458 },
    userData: { wheelRotation: 1.4 }
  }
  syncVehicleProxy(proxy, source)
  assert.equal(proxy.position.x, 12)
  assert.equal(proxy.position.y, 2)
  assert.equal(proxy.position.z, -44)
  assert.equal(proxy.rotationQuaternion.y, 0.25)
  assert.equal(proxy.metadata.wheels[0].rotation.x, 1.4)
  scene.dispose()
  engine.dispose()
})

test('follow camera tracks the proxy with a smoothed chase position', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const proxy = createVehicleProxy(scene)
  const camera = new FreeCamera('follow-test', new Vector3(0, 0, 0), scene)
  proxy.position.set(0, 0, 20)
  updateFollowCamera(camera, proxy, 1 / 60)
  const first = camera.position.clone()
  assert.ok(first.z < 20)
  proxy.position.z = 30
  updateFollowCamera(camera, proxy, 1 / 60)
  assert.ok(camera.position.z > first.z)
  assert.ok(camera.position.z < 30)
  scene.dispose()
  engine.dispose()
})
