import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { createVehicleProxy, syncVehicleProxy, updateFollowCamera, createBabylonVehicleMirror, syncVehicleMirror, syncBabylonCamera, disposeBabylonVehicleMirror } from '../src/babylon/vehicle.js'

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


test('mirrors the real STRADA shell and four wheel geometries into Babylon', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const attribute = (values, size) => ({
    count: values.length / size,
    getX(i) { return values[i * size] },
    getY(i) { return values[i * size + 1] },
    getZ(i) { return values[i * size + 2] }
  })
  const geometry = () => ({
    attributes: {
      position: attribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3),
      normal: attribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3),
      uv: attribute([0, 0, 1, 0, 0, 1], 2)
    },
    index: { array: new Uint16Array([0, 1, 2]) }
  })
  const part = () => ({
    geometry: geometry(),
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 }
  })
  const source = {
    position: { x: 14, y: 1, z: -72 },
    quaternion: { x: 0, y: 0.2, z: 0, w: 0.9797959 },
    scale: { x: 1, y: 1, z: 1 },
    shell: part(),
    rims: [part(), part(), part(), part()],
    params: { paintRGB: { value: { r: 0.2, g: 0.3, b: 0.4 } } }
  }
  const mirror = createBabylonVehicleMirror(scene, source)
  assert.equal(mirror.metadata.parts.length, 5)
  assert.equal(mirror.getChildMeshes().length, 5)
  assert.equal(mirror.position.x, 14)
  assert.equal(mirror.metadata.parts[0].mesh.getTotalVertices(), 3)
  source.position.x = 20
  source.rims[0].position.y = 0.7
  syncVehicleMirror(mirror, source)
  assert.equal(mirror.position.x, 20)
  assert.equal(mirror.metadata.parts[1].mesh.parent.position.y, 0.7)
  assert.equal(mirror.metadata.materials[0].diffuseColor.g, 0.3)

  const camera = new FreeCamera('source-camera-test', new Vector3(0, 0, 0), scene)
  syncBabylonCamera(camera, {
    position: { x: 3, y: 4, z: 5 },
    quaternion: { x: 0, y: 0.1, z: 0, w: 0.9949874 },
    fov: 60, near: 0.2, far: 500
  })
  assert.equal(camera.position.x, 3)
  assert.equal(camera.rotationQuaternion.y, 0.1)
  assert.ok(Math.abs(camera.fov - Math.PI / 3) < 1e-6)
  assert.equal(camera.minZ, 0.2)
  assert.equal(camera.maxZ, 500)
  scene.dispose()
  engine.dispose()
})


test('mirrors nested body, glass, lamp and trim meshes from the full vehicle hierarchy', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const attribute = values => ({
    count: values.length / 3,
    getX(i) { return values[i * 3] },
    getY(i) { return values[i * 3 + 1] },
    getZ(i) { return values[i * 3 + 2] }
  })
  const makeMesh = (name, x) => ({
    name,
    visible: true,
    position: { x, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    geometry: {
      attributes: { position: attribute([0, 0, 0, 1, 0, 0, 0, 1, 0]) },
      index: { array: new Uint16Array([0, 1, 2]) }
    },
    material: { name, color: { r: 0.4, g: 0.5, b: 0.6 }, roughness: 0.5 },
    children: []
  })
  const source = {
    position: { x: 5, y: 0, z: 9 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [
      { ...makeMesh('body', 0), children: [
        makeMesh('glass', 0.2),
        makeMesh('headlamp', -0.3),
        makeMesh('trim', 0.4)
      ] }
    ]
  }
  const mirror = createBabylonVehicleMirror(scene, source)
  assert.equal(mirror.metadata.parts.length, 4)
  assert.equal(mirror.getChildMeshes().length, 4)
  assert.equal(mirror.metadata.nodes.length, 5)
  source.children[0].children[1].visible = false
  source.children[0].children[2].position.x = 0.8
  syncVehicleMirror(mirror, source)
  assert.equal(mirror.metadata.parts[2].mesh.isVisible, false)
  assert.equal(mirror.metadata.parts[3].mesh.parent.position.x, 0.8)
  scene.dispose()
  engine.dispose()
})


test('preserves grouped body and glass materials in the Babylon vehicle mirror', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const attribute = values => ({
    count: values.length / 3,
    getX(i) { return values[i * 3] },
    getY(i) { return values[i * 3 + 1] },
    getZ(i) { return values[i * 3 + 2] }
  })
  const part = {
    name: 'body-with-glass',
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    geometry: {
      attributes: { position: attribute([0, 0, 0, 1, 0, 0, 0, 1, 0]) },
      index: { array: new Uint16Array([0, 1, 2]) },
      groups: [
        { start: 0, count: 3, materialIndex: 0 },
        { start: 0, count: 3, materialIndex: 1 }
      ]
    },
    material: [
      { name: 'paint', color: { r: 0.5, g: 0.1, b: 0.08 }, roughness: 0.45 },
      { name: 'glass', color: { r: 0.1, g: 0.2, b: 0.25 }, opacity: 0.6, roughness: 0.15 }
    ],
    children: []
  }
  const source = {
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [part]
  }
  const mirror = createBabylonVehicleMirror(scene, source)
  const converted = mirror.metadata.parts[0].mesh
  assert.equal(converted.material.subMaterials.length, 2)
  assert.equal(converted.subMeshes.length, 2)
  assert.equal(converted.subMeshes[1].materialIndex, 1)
  disposeBabylonVehicleMirror(mirror)
  assert.equal(mirror.isDisposed(), true)
  scene.dispose()
  engine.dispose()
})


test('updates live deformed vehicle vertex buffers in Babylon', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const positions = [0, 0, 0, 1, 0, 0, 0, 1, 0]
  const position = {
    count: 3,
    version: 0,
    getX(i) { return positions[i * 3] },
    getY(i) { return positions[i * 3 + 1] },
    getZ(i) { return positions[i * 3 + 2] }
  }
  const part = {
    name: 'deforming-shell',
    visible: true,
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    geometry: { attributes: { position }, index: { array: new Uint16Array([0, 1, 2]) } },
    material: { name: 'shell', color: { r: 0.4, g: 0.2, b: 0.1 } },
    children: []
  }
  const source = {
    position: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
    children: [part]
  }
  const mirror = createBabylonVehicleMirror(scene, source)
  const mesh = mirror.metadata.parts[0].mesh
  assert.equal(mesh.getVerticesData('position')[3], 1)
  positions[3] = 1.75
  position.version++
  syncVehicleMirror(mirror, source)
  assert.equal(mesh.getVerticesData('position')[3], 1.75)
  disposeBabylonVehicleMirror(mirror)
  scene.dispose()
  engine.dispose()
})
